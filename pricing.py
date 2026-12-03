"""Shared hourly fee, discount, tax, and overtime calculation helpers."""
from config import Config

PROMO_DISCOUNTS = {
    "CAMPUS20": {"rate": 0.20, "label": "Campus Student/Faculty 20% Off"},
    "EVGREEN": {"rate": 0.10, "label": "Green EV Driver 10% Rebate"},
    "WEEKEND15": {"rate": 0.15, "label": "Mall Weekend 15% Off"},
}


def calculate_fee_breakdown(hourly_rate, hours, promo_code="", vehicle_type=""):
    """Compute itemized base fee, promo discount, GST, and total payable."""
    hours = max(1, min(24, int(hours)))
    rate = float(hourly_rate)
    base_fee = round(rate * hours, 2)

    normalized_promo = (promo_code or "").strip().upper()
    discount_rate = 0.0
    promo_label = None

    if normalized_promo in PROMO_DISCOUNTS:
        if normalized_promo == "EVGREEN" and vehicle_type and vehicle_type != "EV":
            normalized_promo = ""
        else:
            discount_rate = PROMO_DISCOUNTS[normalized_promo]["rate"]
            promo_label = PROMO_DISCOUNTS[normalized_promo]["label"]
    else:
        normalized_promo = ""

    discount_amount = round(base_fee * discount_rate, 2)
    taxable = max(0.0, round(base_fee - discount_amount, 2))
    tax_amount = round(taxable * Config.TAX_RATE, 2)
    total_amount = round(taxable + tax_amount, 2)

    return {
        "hourly_rate": rate,
        "booked_hours": hours,
        "base_fee": base_fee,
        "promo_code": normalized_promo or None,
        "promo_label": promo_label,
        "discount_amount": discount_amount,
        "tax_rate": Config.TAX_RATE,
        "tax_amount": tax_amount,
        "total_amount": total_amount,
    }


def calculate_overtime_fee(overtime_rate, overtime_hours):
    """Compute overtime fee plus 18% GST for extra hours stayed."""
    extra_hours = max(0, int(overtime_hours))
    if extra_hours == 0:
        return 0.0
    raw = float(overtime_rate) * extra_hours
    return round(raw * (1.0 + Config.TAX_RATE), 2)
