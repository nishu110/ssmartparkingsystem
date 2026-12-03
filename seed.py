"""Seed data helper for ParkEase MySQL database."""
from datetime import datetime, timedelta
from pricing import calculate_fee_breakdown

FACILITIES = [
    ("FAC-MALL", "MetroMall Central", "Mall", "Sector 18, City Center", "08:00 AM - 11:30 PM"),
    ("FAC-CAMPUS", "TechVista University Campus", "Campus", "Knowledge Park Phase II", "24 Hours (Gate A & B)"),
]

ZONES = [
    ("Z-MALL-4W", "FAC-MALL", "Level G — Retail Car Plaza", "4-Wheeler", 50.00, 75.00, "Ground Floor", "Direct access to Atrium & Food Court elevators"),
    ("Z-MALL-2W", "FAC-MALL", "Basement 1 — Express Two-Wheeler", "2-Wheeler", 20.00, 30.00, "Basement B1", "Covered helmet-locker bays near North Gate"),
    ("Z-MALL-EV", "FAC-MALL", "Level G — GreenCharge EV Hub", "EV", 70.00, 95.00, "Ground East", "60kW DC fast-charging bays with digital metering"),
    ("Z-CAMP-4W", "FAC-CAMPUS", "North Gate — Faculty & Visitor Lot", "4-Wheeler", 30.00, 45.00, "Surface Lot A", "Shaded bays near Admin & Auditorium Block"),
    ("Z-CAMP-2W", "FAC-CAMPUS", "West Wing — Student Two-Wheeler Bay", "2-Wheeler", 10.00, 20.00, "Surface Lot B", "High-capacity student parking near Library"),
    ("Z-CAMP-EV", "FAC-CAMPUS", "Innovation Hub — Campus EV Bay", "EV", 40.00, 60.00, "Tech Block C", "Smart solar-assisted EV charging slots"),
]


def build_slots():
    slots = []
    # Mall: 10 4W (A1..A10), 8 2W (B1..B8), 6 EV (E1..E6)
    for i in range(1, 11):
        slots.append((f"M4-{i:02d}", "FAC-MALL", "Z-MALL-4W", f"A{i}", "available", False, i in (1, 2)))
    for i in range(1, 9):
        slots.append((f"M2-{i:02d}", "FAC-MALL", "Z-MALL-2W", f"B{i}", "available", False, False))
    for i in range(1, 7):
        slots.append((f"ME-{i:02d}", "FAC-MALL", "Z-MALL-EV", f"E{i}", "available", True, i == 1))

    # Campus: 8 4W (N1..N8), 6 2W (W1..W6), 4 EV (V1..V4)
    for i in range(1, 9):
        slots.append((f"C4-{i:02d}", "FAC-CAMPUS", "Z-CAMP-4W", f"N{i}", "available", False, i == 1))
    for i in range(1, 7):
        slots.append((f"C2-{i:02d}", "FAC-CAMPUS", "Z-CAMP-2W", f"W{i}", "available", False, False))
    for i in range(1, 5):
        slots.append((f"CE-{i:02d}", "FAC-CAMPUS", "Z-CAMP-EV", f"V{i}", "available", True, False))

    status_overrides = {
        "M4-02": "occupied",
        "M4-04": "reserved",
        "M4-07": "occupied",
        "M2-02": "occupied",
        "M2-05": "reserved",
        "ME-02": "occupied",
        "ME-05": "maintenance",
        "C4-02": "occupied",
        "C4-04": "reserved",
        "C2-03": "occupied",
        "CE-02": "maintenance",
    }
    return [
        (sid, fid, zid, code, status_overrides.get(sid, st), ev, acc)
        for sid, fid, zid, code, st, ev, acc in slots
    ]


def reset_and_seed(cur):
    cur.execute("DELETE FROM gate_logs")
    cur.execute("DELETE FROM bookings")
    cur.execute("DELETE FROM parking_slots")
    cur.execute("DELETE FROM zones")
    cur.execute("DELETE FROM facilities")

    cur.executemany(
        "INSERT INTO facilities (facility_id, name, facility_type, location, open_hours) VALUES (%s, %s, %s, %s, %s)",
        FACILITIES,
    )
    cur.executemany(
        "INSERT INTO zones (zone_id, facility_id, zone_name, vehicle_type, hourly_rate, overtime_rate, floor_label, description) VALUES (%s, %s, %s, %s, %s, %s, %s, %s)",
        ZONES,
    )
    cur.executemany(
        "INSERT INTO parking_slots (slot_id, facility_id, zone_id, slot_code, status, has_ev_charger, is_accessible) VALUES (%s, %s, %s, %s, %s, %s, %s)",
        build_slots(),
    )

    now = datetime.utcnow()
    sample_bookings = [
        ("PK-2026-1001", "FAC-MALL", "Z-MALL-4W", "M4-02", "Aarav Mehta", "9876543210", "DL-04-CA-4821", "4-Wheeler", 3, 50.00, "WEEKEND15", "active", now - timedelta(minutes=80), now - timedelta(minutes=70), now + timedelta(minutes=110), None, 0.0),
        ("PK-2026-1002", "FAC-MALL", "Z-MALL-4W", "M4-04", "Sneha Verma", "9811223344", "HR-26-DK-1904", "4-Wheeler", 2, 50.00, "", "reserved", now - timedelta(minutes=15), None, now + timedelta(hours=2), None, 0.0),
        ("PK-2026-1003", "FAC-MALL", "Z-MALL-2W", "M2-02", "Rohan Kapoor", "9910088776", "DL-08-SB-7720", "2-Wheeler", 4, 20.00, "", "active", now - timedelta(minutes=120), now - timedelta(minutes=110), now + timedelta(minutes=130), None, 0.0),
        ("PK-2026-1004", "FAC-MALL", "Z-MALL-EV", "ME-02", "Ishita Nair", "9822334455", "DL-01-EV-9012", "EV", 2, 70.00, "EVGREEN", "active", now - timedelta(minutes=45), now - timedelta(minutes=40), now + timedelta(minutes=80), None, 0.0),
        ("PK-2026-1005", "FAC-CAMPUS", "Z-CAMP-4W", "C4-02", "Prof. Vikram Rao", "9810456789", "UP-16-AG-2211", "4-Wheeler", 5, 30.00, "CAMPUS20", "active", now - timedelta(minutes=100), now - timedelta(minutes=95), now + timedelta(minutes=205), None, 0.0),
        ("PK-2026-1006", "FAC-CAMPUS", "Z-CAMP-4W", "C4-04", "Ananya Iyer", "9899112233", "DL-03-CG-6640", "4-Wheeler", 3, 30.00, "CAMPUS20", "reserved", now - timedelta(minutes=10), None, now + timedelta(hours=3), None, 0.0),
    ]

    for (
        pass_code, fid, zid, sid, driver, phone, veh, vtype, hours, rate, promo,
        status, sched, entry, exp_exit, act_exit, ot
    ) in sample_bookings:
        fees = calculate_fee_breakdown(rate, hours, promo, vtype)
        cur.execute(
            """
            INSERT INTO bookings (
                pass_code, facility_id, zone_id, slot_id,
                driver_name, phone, vehicle_number, vehicle_type,
                booked_hours, hourly_rate, promo_code, discount_amount,
                base_fee, tax_amount, overtime_fee, total_amount,
                status, scheduled_entry, actual_entry_time, expected_exit_time, actual_exit_time
            ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            """,
            (
                pass_code, fid, zid, sid, driver, phone, veh, vtype,
                hours, fees["hourly_rate"], fees["promo_code"], fees["discount_amount"],
                fees["base_fee"], fees["tax_amount"], ot, fees["total_amount"],
                status, sched, entry, exp_exit, act_exit,
            ),
        )

    cur.execute(
        """
        INSERT INTO gate_logs (facility_id, pass_code, slot_id, event_type, details) VALUES
        ('FAC-MALL', 'PK-2026-1001', 'M4-02', 'CHECK_IN', 'Gate Entry verified for DL-04-CA-4821'),
        ('FAC-MALL', 'PK-2026-1002', 'M4-04', 'BOOKED', 'Slot A4 pre-booked by Sneha Verma (HR-26-DK-1904)'),
        ('FAC-MALL', NULL, 'ME-05', 'MAINTENANCE_ON', 'Slot E5 marked as maintenance'),
        ('FAC-CAMPUS', 'PK-2026-1005', 'C4-02', 'CHECK_IN', 'Gate Entry verified for UP-16-AG-2211'),
        ('FAC-CAMPUS', 'PK-2026-1006', 'C4-04', 'BOOKED', 'Slot N4 pre-booked by Ananya Iyer (DL-03-CG-6640)')
        """
    )
