"""ParkEase Flask + MySQL REST API and static frontend server."""
from datetime import datetime, timedelta, timezone
from decimal import Decimal
import math
import os
import re
from flask import Flask, jsonify, request, send_from_directory

from config import Config
from db import db_cursor
from pricing import calculate_fee_breakdown, calculate_overtime_fee
from seed import reset_and_seed

FRONTEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "frontend"))

app = Flask(__name__, static_folder=FRONTEND_DIR, static_url_path="")


def serialize_row(row):
    """Convert MySQL Decimal/datetime values into JSON-safe types."""
    if not row:
        return row
    out = {}
    for key, val in row.items():
        if isinstance(val, Decimal):
            out[key] = float(val)
        elif isinstance(val, datetime):
            out[key] = val.replace(tzinfo=timezone.utc).isoformat()
        elif isinstance(val, (bool, int, float, str)) or val is None:
            out[key] = val
        else:
            out[key] = str(val)
    return out


def serialize_rows(rows):
    return [serialize_row(r) for r in rows]


def generate_pass_code(cursor):
    """Generate sequential pass codes like PK-2026-1001."""
    cursor.execute("SELECT COALESCE(MAX(booking_id), 0) AS max_id FROM bookings")
    max_id = cursor.fetchone()["max_id"]
    return f"PK-2026-{1001 + int(max_id)}"


@app.route("/api/health", methods=["GET"])
def health():
    try:
        with db_cursor() as (_, cur):
            cur.execute("SELECT 1 AS ok")
            cur.fetchone()
        return jsonify({"status": "ok", "backend": "python-flask-mysql"})
    except Exception as exc:
        return jsonify({"status": "error", "error": str(exc)}), 500


@app.route("/api/overview", methods=["GET"])
def overview():
    facility_id = request.args.get("facility_id", "").strip()
    with db_cursor() as (_, cur):
        cur.execute("SELECT * FROM facilities ORDER BY facility_id")
        facilities = serialize_rows(cur.fetchall())

        if not facility_id and facilities:
            facility_id = facilities[0]["facility_id"]

        cur.execute(
            "SELECT * FROM zones WHERE facility_id = %s ORDER BY zone_id",
            (facility_id,),
        )
        zones = serialize_rows(cur.fetchall())

        cur.execute(
            "SELECT * FROM parking_slots WHERE facility_id = %s ORDER BY slot_code",
            (facility_id,),
        )
        slots = serialize_rows(cur.fetchall())

        cur.execute(
            """
            SELECT b.*, z.zone_name, s.slot_code, f.name AS facility_name
            FROM bookings b
            JOIN zones z ON b.zone_id = z.zone_id
            JOIN parking_slots s ON b.slot_id = s.slot_id
            JOIN facilities f ON b.facility_id = f.facility_id
            WHERE b.facility_id = %s
            ORDER BY b.created_at DESC
            LIMIT 50
            """,
            (facility_id,),
        )
        bookings = serialize_rows(cur.fetchall())

        cur.execute(
            """
            SELECT * FROM gate_logs
            WHERE facility_id = %s
            ORDER BY created_at DESC
            LIMIT 25
            """,
            (facility_id,),
        )
        logs = serialize_rows(cur.fetchall())

    counts = {"available": 0, "reserved": 0, "occupied": 0, "maintenance": 0, "total": len(slots)}
    for slot in slots:
        st = slot["status"]
        if st in counts:
            counts[st] += 1

    revenue = round(
        sum(float(b["total_amount"]) + float(b["overtime_fee"]) for b in bookings if b["status"] != "cancelled"),
        2,
    )
    overtime_total = round(
        sum(float(b["overtime_fee"]) for b in bookings if b["status"] != "cancelled"),
        2,
    )

    return jsonify(
        {
            "facilities": facilities,
            "activeFacilityId": facility_id,
            "zones": zones,
            "slots": slots,
            "counts": counts,
            "revenue": revenue,
            "overtimeTotal": overtime_total,
            "bookings": bookings,
            "logs": logs,
        }
    )


@app.route("/api/calculate-fee", methods=["GET"])
def calculate_fee():
    zone_id = request.args.get("zone_id", "").strip()
    hours = request.args.get("hours", "2")
    promo = request.args.get("promo", "")

    try:
        hours_int = int(hours)
    except ValueError:
        return jsonify({"error": "Invalid hours value"}), 400

    with db_cursor() as (_, cur):
        cur.execute("SELECT * FROM zones WHERE zone_id = %s", (zone_id,))
        zone = cur.fetchone()
        if not zone:
            return jsonify({"error": "Zone not found"}), 404

    breakdown = calculate_fee_breakdown(
        zone["hourly_rate"], hours_int, promo, zone["vehicle_type"]
    )
    return jsonify({"zone_id": zone_id, "zone_name": zone["zone_name"], **breakdown})


@app.route("/api/bookings", methods=["GET"])
def list_bookings():
    facility_id = request.args.get("facility_id", "").strip()
    query = request.args.get("q", "").strip()
    status = request.args.get("status", "").strip()

    sql = """
        SELECT b.*, z.zone_name, z.overtime_rate, s.slot_code, f.name AS facility_name
        FROM bookings b
        JOIN zones z ON b.zone_id = z.zone_id
        JOIN parking_slots s ON b.slot_id = s.slot_id
        JOIN facilities f ON b.facility_id = f.facility_id
        WHERE 1=1
    """
    params = []
    if facility_id:
        sql += " AND b.facility_id = %s"
        params.append(facility_id)
    if status:
        sql += " AND b.status = %s"
        params.append(status)
    if query:
        like = f"%{query}%"
        sql += " AND (b.pass_code LIKE %s OR b.vehicle_number LIKE %s OR b.driver_name LIKE %s OR b.phone LIKE %s)"
        params.extend([like, like, like, like])

    sql += " ORDER BY b.created_at DESC LIMIT 100"

    with db_cursor() as (_, cur):
        cur.execute(sql, tuple(params))
        rows = serialize_rows(cur.fetchall())

    return jsonify({"bookings": rows})


@app.route("/api/bookings/<pass_code>", methods=["GET"])
def get_booking(pass_code):
    code = pass_code.strip().upper()
    with db_cursor() as (_, cur):
        cur.execute(
            """
            SELECT b.*, z.zone_name, z.floor_label, z.overtime_rate,
                   s.slot_code, f.name AS facility_name, f.location AS facility_location
            FROM bookings b
            JOIN zones z ON b.zone_id = z.zone_id
            JOIN parking_slots s ON b.slot_id = s.slot_id
            JOIN facilities f ON b.facility_id = f.facility_id
            WHERE b.pass_code = %s
            """,
            (code,),
        )
        booking = serialize_row(cur.fetchone())
    if not booking:
        return jsonify({"error": "Digital pass not found"}), 404
    return jsonify({"booking": booking})


@app.route("/api/bookings", methods=["POST"])
def create_booking():
    data = request.get_json(silent=True) or {}
    slot_id = (data.get("slot_id") or "").strip()
    driver_name = (data.get("driver_name") or "").strip()
    phone = re.sub(r"\s+", "", str(data.get("phone") or ""))
    vehicle_number = (data.get("vehicle_number") or "").strip().upper()
    promo_code = (data.get("promo_code") or "").strip().upper()

    try:
        booked_hours = int(data.get("booked_hours", 2))
    except (TypeError, ValueError):
        return jsonify({"error": "Booked hours must be an integer between 1 and 24"}), 400

    if not slot_id or not driver_name or not phone or not vehicle_number:
        return jsonify({"error": "All required booking fields must be filled"}), 400
    if not re.fullmatch(r"\d{10}", phone):
        return jsonify({"error": "Please enter a valid 10-digit mobile number"}), 400
    if booked_hours < 1 or booked_hours > 24:
        return jsonify({"error": "Duration must be between 1 and 24 hours"}), 400

    with db_cursor(commit=True) as (_, cur):
        cur.execute(
            """
            SELECT s.*, z.hourly_rate, z.vehicle_type, z.zone_name, z.floor_label,
                   f.name AS facility_name, f.location AS facility_location
            FROM parking_slots s
            JOIN zones z ON s.zone_id = z.zone_id
            JOIN facilities f ON s.facility_id = f.facility_id
            WHERE s.slot_id = %s
            FOR UPDATE
            """,
            (slot_id,),
        )
        slot = cur.fetchone()
        if not slot:
            return jsonify({"error": "Selected parking slot does not exist"}), 404
        if slot["status"] != "available":
            return jsonify({"error": f"Slot {slot['slot_code']} is currently {slot['status']}"}), 409

        fees = calculate_fee_breakdown(
            slot["hourly_rate"], booked_hours, promo_code, slot["vehicle_type"]
        )
        pass_code = generate_pass_code(cur)
        now = datetime.utcnow()
        expected_exit = now + timedelta(hours=booked_hours)

        cur.execute(
            """
            INSERT INTO bookings (
                pass_code, facility_id, zone_id, slot_id,
                driver_name, phone, vehicle_number, vehicle_type,
                booked_hours, hourly_rate, promo_code, discount_amount,
                base_fee, tax_amount, overtime_fee, total_amount,
                status, scheduled_entry, expected_exit_time
            ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, 0.00, %s, 'reserved', %s, %s)
            """,
            (
                pass_code,
                slot["facility_id"],
                slot["zone_id"],
                slot_id,
                driver_name,
                phone,
                vehicle_number,
                slot["vehicle_type"],
                booked_hours,
                fees["hourly_rate"],
                fees["promo_code"],
                fees["discount_amount"],
                fees["base_fee"],
                fees["tax_amount"],
                fees["total_amount"],
                now,
                expected_exit,
            ),
        )

        cur.execute(
            "UPDATE parking_slots SET status = 'reserved' WHERE slot_id = %s",
            (slot_id,),
        )
        cur.execute(
            """
            INSERT INTO gate_logs (facility_id, pass_code, slot_id, event_type, details)
            VALUES (%s, %s, %s, 'BOOKED', %s)
            """,
            (
                slot["facility_id"],
                pass_code,
                slot_id,
                f"Slot {slot['slot_code']} pre-booked by {driver_name} ({vehicle_number}) for {booked_hours}h",
            ),
        )

        cur.execute(
            """
            SELECT b.*, z.zone_name, z.floor_label, z.overtime_rate,
                   s.slot_code, f.name AS facility_name, f.location AS facility_location
            FROM bookings b
            JOIN zones z ON b.zone_id = z.zone_id
            JOIN parking_slots s ON b.slot_id = s.slot_id
            JOIN facilities f ON b.facility_id = f.facility_id
            WHERE b.pass_code = %s
            """,
            (pass_code,),
        )
        booking = serialize_row(cur.fetchone())

    return jsonify({"booking": booking}), 201


@app.route("/api/gate/checkin", methods=["POST"])
def gate_checkin():
    data = request.get_json(silent=True) or {}
    pass_code = (data.get("pass_code") or "").strip().upper()
    if not pass_code:
        return jsonify({"error": "Pass code is required"}), 400

    with db_cursor(commit=True) as (_, cur):
        cur.execute("SELECT * FROM bookings WHERE pass_code = %s FOR UPDATE", (pass_code,))
        booking = cur.fetchone()
        if not booking:
            return jsonify({"error": f"Pass {pass_code} not found"}), 404
        if booking["status"] != "reserved":
            return jsonify({"error": f"Pass {pass_code} cannot check in (status: {booking['status']})"}), 409

        now = datetime.utcnow()
        expected_exit = now + timedelta(hours=int(booking["booked_hours"]))
        cur.execute(
            """
            UPDATE bookings
            SET status = 'active', actual_entry_time = %s, expected_exit_time = %s
            WHERE pass_code = %s
            """,
            (now, expected_exit, pass_code),
        )
        cur.execute(
            "UPDATE parking_slots SET status = 'occupied' WHERE slot_id = %s",
            (booking["slot_id"],),
        )
        cur.execute(
            """
            INSERT INTO gate_logs (facility_id, pass_code, slot_id, event_type, details)
            VALUES (%s, %s, %s, 'CHECK_IN', %s)
            """,
            (
                booking["facility_id"],
                pass_code,
                booking["slot_id"],
                f"Gate Entry verified for {booking['vehicle_number']}",
            ),
        )

    return get_booking(pass_code)


@app.route("/api/gate/checkout", methods=["POST"])
def gate_checkout():
    data = request.get_json(silent=True) or {}
    pass_code = (data.get("pass_code") or "").strip().upper()
    simulated_extra_hours = int(data.get("simulated_extra_hours") or 0)
    if not pass_code:
        return jsonify({"error": "Pass code is required"}), 400

    with db_cursor(commit=True) as (_, cur):
        cur.execute(
            """
            SELECT b.*, z.overtime_rate
            FROM bookings b
            JOIN zones z ON b.zone_id = z.zone_id
            WHERE b.pass_code = %s
            FOR UPDATE
            """,
            (pass_code,),
        )
        booking = cur.fetchone()
        if not booking:
            return jsonify({"error": f"Pass {pass_code} not found"}), 404
        if booking["status"] != "active":
            return jsonify({"error": f"Pass {pass_code} must be active to check out (status: {booking['status']})"}), 409

        now = datetime.utcnow()
        extra_hours = max(0, simulated_extra_hours)
        if extra_hours == 0 and booking["expected_exit_time"] and now > booking["expected_exit_time"]:
            diff_seconds = (now - booking["expected_exit_time"]).total_seconds()
            extra_hours = math.ceil(diff_seconds / 3600.0)

        overtime_fee = calculate_overtime_fee(booking["overtime_rate"], extra_hours)

        cur.execute(
            """
            UPDATE bookings
            SET status = 'completed', actual_exit_time = %s, overtime_fee = %s
            WHERE pass_code = %s
            """,
            (now, overtime_fee, pass_code),
        )
        cur.execute(
            "UPDATE parking_slots SET status = 'available' WHERE slot_id = %s",
            (booking["slot_id"],),
        )
        cur.execute(
            """
            INSERT INTO gate_logs (facility_id, pass_code, slot_id, event_type, details)
            VALUES (%s, %s, %s, 'CHECK_OUT', %s)
            """,
            (
                booking["facility_id"],
                pass_code,
                booking["slot_id"],
                f"Gate Exit processed for {booking['vehicle_number']} (Overtime: INR {overtime_fee:.2f})",
            ),
        )

    return get_booking(pass_code)


@app.route("/api/bookings/<pass_code>/cancel", methods=["POST"])
def cancel_booking(pass_code):
    code = pass_code.strip().upper()
    with db_cursor(commit=True) as (_, cur):
        cur.execute("SELECT * FROM bookings WHERE pass_code = %s FOR UPDATE", (code,))
        booking = cur.fetchone()
        if not booking:
            return jsonify({"error": f"Pass {code} not found"}), 404
        if booking["status"] != "reserved":
            return jsonify({"error": f"Only reserved passes can be cancelled (current: {booking['status']})"}), 409

        cur.execute("UPDATE bookings SET status = 'cancelled' WHERE pass_code = %s", (code,))
        cur.execute("UPDATE parking_slots SET status = 'available' WHERE slot_id = %s", (booking["slot_id"],))
        cur.execute(
            """
            INSERT INTO gate_logs (facility_id, pass_code, slot_id, event_type, details)
            VALUES (%s, %s, %s, 'CANCELLED', %s)
            """,
            (
                booking["facility_id"],
                code,
                booking["slot_id"],
                f"Reservation {code} cancelled and bay released",
            ),
        )

    return get_booking(code)


@app.route("/api/slots/<slot_id>/maintenance", methods=["POST"])
def toggle_maintenance(slot_id):
    with db_cursor(commit=True) as (_, cur):
        cur.execute("SELECT * FROM parking_slots WHERE slot_id = %s FOR UPDATE", (slot_id,))
        slot = cur.fetchone()
        if not slot:
            return jsonify({"error": "Slot not found"}), 404
        if slot["status"] in ("reserved", "occupied"):
            return jsonify({"error": f"Cannot toggle maintenance while slot is {slot['status']}"}), 409

        new_status = "maintenance" if slot["status"] == "available" else "available"
        event_type = "MAINTENANCE_ON" if new_status == "maintenance" else "MAINTENANCE_OFF"
        cur.execute(
            "UPDATE parking_slots SET status = %s WHERE slot_id = %s",
            (new_status, slot_id),
        )
        cur.execute(
            """
            INSERT INTO gate_logs (facility_id, pass_code, slot_id, event_type, details)
            VALUES (%s, NULL, %s, %s, %s)
            """,
            (
                slot["facility_id"],
                slot_id,
                event_type,
                f"Slot {slot['slot_code']} marked as {new_status}",
            ),
        )
        cur.execute("SELECT * FROM parking_slots WHERE slot_id = %s", (slot_id,))
        updated = serialize_row(cur.fetchone())

    return jsonify({"slot": updated})


@app.route("/api/demo/reset", methods=["POST"])
def demo_reset():
    with db_cursor(commit=True) as (_, cur):
        reset_and_seed(cur)
    return jsonify({"status": "reset"})


@app.route("/", defaults={"path": ""})
@app.route("/<path:path>")
def serve_frontend(path):
    if path and os.path.exists(os.path.join(FRONTEND_DIR, path)):
        return send_from_directory(FRONTEND_DIR, path)
    return send_from_directory(FRONTEND_DIR, "index.html")


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=Config.PORT, debug=Config.DEBUG)
