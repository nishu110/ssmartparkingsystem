const fs = require('fs');
const path = require('path');

const TAX_RATE = 0.18;

const PROMO_DISCOUNTS = {
  CAMPUS20: { rate: 0.2, label: 'Campus Student/Faculty 20% Off' },
  EVGREEN: { rate: 0.1, label: 'Green EV Driver 10% Rebate' },
  WEEKEND15: { rate: 0.15, label: 'Mall Weekend 15% Off' }
};

function calculateFeeBreakdown(hourlyRate, hours, promoCode = '', vehicleType = '') {
  const bookedHours = Math.max(1, Math.min(24, parseInt(hours, 10) || 1));
  const rate = Number(hourlyRate);
  const baseFee = Number((rate * bookedHours).toFixed(2));

  let normalizedPromo = String(promoCode || '').trim().toUpperCase();
  let discountRate = 0;
  let promoLabel = null;

  if (PROMO_DISCOUNTS[normalizedPromo]) {
    if (normalizedPromo === 'EVGREEN' && vehicleType && vehicleType !== 'EV') {
      normalizedPromo = '';
    } else {
      discountRate = PROMO_DISCOUNTS[normalizedPromo].rate;
      promoLabel = PROMO_DISCOUNTS[normalizedPromo].label;
    }
  } else {
    normalizedPromo = '';
  }

  const discountAmount = Number((baseFee * discountRate).toFixed(2));
  const taxable = Math.max(0, Number((baseFee - discountAmount).toFixed(2)));
  const taxAmount = Number((taxable * TAX_RATE).toFixed(2));
  const totalAmount = Number((taxable + taxAmount).toFixed(2));

  return {
    hourly_rate: rate,
    booked_hours: bookedHours,
    base_fee: baseFee,
    promo_code: normalizedPromo || null,
    promo_label: promoLabel,
    discount_amount: discountAmount,
    tax_rate: TAX_RATE,
    tax_amount: taxAmount,
    total_amount: totalAmount
  };
}

function calculateOvertimeFee(overtimeRate, extraHours) {
  const hrs = Math.max(0, parseInt(extraHours, 10) || 0);
  if (hrs === 0) return 0;
  return Number((Number(overtimeRate) * hrs * (1 + TAX_RATE)).toFixed(2));
}

function createInitialStore() {
  const facilities = [
    {
      facility_id: 'FAC-MALL',
      name: 'MetroMall Central',
      facility_type: 'Mall',
      location: 'Sector 18, City Center',
      open_hours: '08:00 AM - 11:30 PM'
    },
    {
      facility_id: 'FAC-CAMPUS',
      name: 'TechVista University Campus',
      facility_type: 'Campus',
      location: 'Knowledge Park Phase II',
      open_hours: '24 Hours (Gate A & B)'
    }
  ];

  const zones = [
    {
      zone_id: 'Z-MALL-4W',
      facility_id: 'FAC-MALL',
      zone_name: 'Level G — Retail Car Plaza',
      vehicle_type: '4-Wheeler',
      hourly_rate: 50,
      overtime_rate: 75,
      floor_label: 'Ground Floor',
      description: 'Direct access to Atrium & Food Court elevators'
    },
    {
      zone_id: 'Z-MALL-2W',
      facility_id: 'FAC-MALL',
      zone_name: 'Basement 1 — Express Two-Wheeler',
      vehicle_type: '2-Wheeler',
      hourly_rate: 20,
      overtime_rate: 30,
      floor_label: 'Basement B1',
      description: 'Covered helmet-locker bays near North Gate'
    },
    {
      zone_id: 'Z-MALL-EV',
      facility_id: 'FAC-MALL',
      zone_name: 'Level G — GreenCharge EV Hub',
      vehicle_type: 'EV',
      hourly_rate: 70,
      overtime_rate: 95,
      floor_label: 'Ground East',
      description: '60kW DC fast-charging bays with digital metering'
    },
    {
      zone_id: 'Z-CAMP-4W',
      facility_id: 'FAC-CAMPUS',
      zone_name: 'North Gate — Faculty & Visitor Lot',
      vehicle_type: '4-Wheeler',
      hourly_rate: 30,
      overtime_rate: 45,
      floor_label: 'Surface Lot A',
      description: 'Shaded bays near Admin & Auditorium Block'
    },
    {
      zone_id: 'Z-CAMP-2W',
      facility_id: 'FAC-CAMPUS',
      zone_name: 'West Wing — Student Two-Wheeler Bay',
      vehicle_type: '2-Wheeler',
      hourly_rate: 10,
      overtime_rate: 20,
      floor_label: 'Surface Lot B',
      description: 'High-capacity student parking near Library'
    },
    {
      zone_id: 'Z-CAMP-EV',
      facility_id: 'FAC-CAMPUS',
      zone_name: 'Innovation Hub — Campus EV Bay',
      vehicle_type: 'EV',
      hourly_rate: 40,
      overtime_rate: 60,
      floor_label: 'Tech Block C',
      description: 'Smart solar-assisted EV charging slots'
    }
  ];

  const slots = [];
  const pad = n => String(n).padStart(2, '0');
  for (let i = 1; i <= 10; i++) {
    slots.push({ slot_id: `M4-${pad(i)}`, facility_id: 'FAC-MALL', zone_id: 'Z-MALL-4W', slot_code: `A${i}`, status: 'available', has_ev_charger: false, is_accessible: i <= 2 });
  }
  for (let i = 1; i <= 8; i++) {
    slots.push({ slot_id: `M2-${pad(i)}`, facility_id: 'FAC-MALL', zone_id: 'Z-MALL-2W', slot_code: `B${i}`, status: 'available', has_ev_charger: false, is_accessible: false });
  }
  for (let i = 1; i <= 6; i++) {
    slots.push({ slot_id: `ME-${pad(i)}`, facility_id: 'FAC-MALL', zone_id: 'Z-MALL-EV', slot_code: `E${i}`, status: 'available', has_ev_charger: true, is_accessible: i === 1 });
  }
  for (let i = 1; i <= 8; i++) {
    slots.push({ slot_id: `C4-${pad(i)}`, facility_id: 'FAC-CAMPUS', zone_id: 'Z-CAMP-4W', slot_code: `N${i}`, status: 'available', has_ev_charger: false, is_accessible: i === 1 });
  }
  for (let i = 1; i <= 6; i++) {
    slots.push({ slot_id: `C2-${pad(i)}`, facility_id: 'FAC-CAMPUS', zone_id: 'Z-CAMP-2W', slot_code: `W${i}`, status: 'available', has_ev_charger: false, is_accessible: false });
  }
  for (let i = 1; i <= 4; i++) {
    slots.push({ slot_id: `CE-${pad(i)}`, facility_id: 'FAC-CAMPUS', zone_id: 'Z-CAMP-EV', slot_code: `V${i}`, status: 'available', has_ev_charger: true, is_accessible: false });
  }

  const overrides = {
    'M4-02': 'occupied',
    'M4-04': 'reserved',
    'M4-07': 'occupied',
    'M2-02': 'occupied',
    'M2-05': 'reserved',
    'ME-02': 'occupied',
    'ME-05': 'maintenance',
    'C4-02': 'occupied',
    'C4-04': 'reserved',
    'C2-03': 'occupied',
    'CE-02': 'maintenance'
  };
  for (const s of slots) {
    if (overrides[s.slot_id]) s.status = overrides[s.slot_id];
  }

  const now = Date.now();
  const iso = ms => new Date(ms).toISOString();

  const makeBooking = (id, passCode, facilityId, zoneId, slotId, driverName, phone, vehicleNumber, vehicleType, hours, rate, promo, status, schedMs, entryMs, expExitMs) => {
    const fees = calculateFeeBreakdown(rate, hours, promo, vehicleType);
    return {
      booking_id: id,
      pass_code: passCode,
      facility_id: facilityId,
      zone_id: zoneId,
      slot_id: slotId,
      driver_name: driverName,
      phone,
      vehicle_number: vehicleNumber,
      vehicle_type: vehicleType,
      booked_hours: hours,
      hourly_rate: fees.hourly_rate,
      promo_code: fees.promo_code,
      discount_amount: fees.discount_amount,
      base_fee: fees.base_fee,
      tax_amount: fees.tax_amount,
      overtime_fee: 0,
      total_amount: fees.total_amount,
      status,
      scheduled_entry: iso(schedMs),
      actual_entry_time: entryMs ? iso(entryMs) : null,
      expected_exit_time: iso(expExitMs),
      actual_exit_time: null,
      created_at: iso(schedMs)
    };
  };

  const bookings = [
    makeBooking(1, 'PK-2026-1001', 'FAC-MALL', 'Z-MALL-4W', 'M4-02', 'Aarav Mehta', '9876543210', 'DL-04-CA-4821', '4-Wheeler', 3, 50, 'WEEKEND15', 'active', now - 80 * 60000, now - 70 * 60000, now + 110 * 60000),
    makeBooking(2, 'PK-2026-1002', 'FAC-MALL', 'Z-MALL-4W', 'M4-04', 'Sneha Verma', '9811223344', 'HR-26-DK-1904', '4-Wheeler', 2, 50, '', 'reserved', now - 15 * 60000, null, now + 120 * 60000),
    makeBooking(3, 'PK-2026-1003', 'FAC-MALL', 'Z-MALL-2W', 'M2-02', 'Rohan Kapoor', '9910088776', 'DL-08-SB-7720', '2-Wheeler', 4, 20, '', 'active', now - 120 * 60000, now - 110 * 60000, now + 130 * 60000),
    makeBooking(4, 'PK-2026-1004', 'FAC-MALL', 'Z-MALL-EV', 'ME-02', 'Ishita Nair', '9822334455', 'DL-01-EV-9012', 'EV', 2, 70, 'EVGREEN', 'active', now - 45 * 60000, now - 40 * 60000, now + 80 * 60000),
    makeBooking(5, 'PK-2026-1005', 'FAC-CAMPUS', 'Z-CAMP-4W', 'C4-02', 'Prof. Vikram Rao', '9810456789', 'UP-16-AG-2211', '4-Wheeler', 5, 30, 'CAMPUS20', 'active', now - 100 * 60000, now - 95 * 60000, now + 205 * 60000),
    makeBooking(6, 'PK-2026-1006', 'FAC-CAMPUS', 'Z-CAMP-4W', 'C4-04', 'Ananya Iyer', '9899112233', 'DL-03-CG-6640', '4-Wheeler', 3, 30, 'CAMPUS20', 'reserved', now - 10 * 60000, null, now + 180 * 60000)
  ];

  const logs = [
    { log_id: 1, facility_id: 'FAC-MALL', pass_code: 'PK-2026-1001', slot_id: 'M4-02', event_type: 'CHECK_IN', details: 'Gate Entry verified for DL-04-CA-4821', created_at: iso(now - 70 * 60000) },
    { log_id: 2, facility_id: 'FAC-MALL', pass_code: 'PK-2026-1002', slot_id: 'M4-04', event_type: 'BOOKED', details: 'Slot A4 pre-booked by Sneha Verma (HR-26-DK-1904)', created_at: iso(now - 15 * 60000) },
    { log_id: 3, facility_id: 'FAC-MALL', pass_code: null, slot_id: 'ME-05', event_type: 'MAINTENANCE_ON', details: 'Slot E5 marked as maintenance', created_at: iso(now - 50 * 60000) },
    { log_id: 4, facility_id: 'FAC-CAMPUS', pass_code: 'PK-2026-1005', slot_id: 'C4-02', event_type: 'CHECK_IN', details: 'Gate Entry verified for UP-16-AG-2211', created_at: iso(now - 95 * 60000) },
    { log_id: 5, facility_id: 'FAC-CAMPUS', pass_code: 'PK-2026-1006', slot_id: 'C4-04', event_type: 'BOOKED', details: 'Slot N4 pre-booked by Ananya Iyer (DL-03-CG-6640)', created_at: iso(now - 10 * 60000) }
  ];

  return {
    facilities,
    zones,
    slots,
    bookings,
    logs,
    nextBookingId: 7,
    nextLogId: 6
  };
}

class ParkEaseEngine {
  constructor(dataFile) {
    this.dataFile = dataFile;
    this.memoryStore = null;
  }

  load() {
    try {
      if (fs.existsSync(this.dataFile)) {
        const raw = fs.readFileSync(this.dataFile, 'utf8');
        this.memoryStore = JSON.parse(raw);
        return this.memoryStore;
      }
    } catch (_) {
      // Fall back to fresh store
    }
    this.memoryStore = this.memoryStore || createInitialStore();
    this.save(this.memoryStore);
    return this.memoryStore;
  }

  save(store) {
    this.memoryStore = store;
    try {
      fs.mkdirSync(path.dirname(this.dataFile), { recursive: true });
      fs.writeFileSync(this.dataFile, JSON.stringify(store, null, 2), 'utf8');
    } catch (_) {
      // Keep in-memory state if filesystem is read-only
    }
  }

  enrichBooking(store, b) {
    const zone = store.zones.find(z => z.zone_id === b.zone_id) || {};
    const slot = store.slots.find(s => s.slot_id === b.slot_id) || {};
    const facility = store.facilities.find(f => f.facility_id === b.facility_id) || {};
    return {
      ...b,
      zone_name: zone.zone_name || '',
      floor_label: zone.floor_label || '',
      overtime_rate: zone.overtime_rate || 0,
      slot_code: slot.slot_code || '',
      facility_name: facility.name || '',
      facility_location: facility.location || ''
    };
  }

  getOverview(facilityId = '') {
    const store = this.load();
    const activeFacilityId = facilityId && store.facilities.some(f => f.facility_id === facilityId)
      ? facilityId
      : store.facilities[0].facility_id;

    const zones = store.zones.filter(z => z.facility_id === activeFacilityId);
    const slots = store.slots.filter(s => s.facility_id === activeFacilityId);
    const bookings = store.bookings
      .filter(b => b.facility_id === activeFacilityId)
      .slice()
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      .map(b => this.enrichBooking(store, b));
    const logs = store.logs
      .filter(l => l.facility_id === activeFacilityId)
      .slice()
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      .slice(0, 25);

    const counts = { available: 0, reserved: 0, occupied: 0, maintenance: 0, total: slots.length };
    for (const s of slots) {
      if (counts[s.status] !== undefined) counts[s.status]++;
    }

    const revenue = Number(
      bookings
        .filter(b => b.status !== 'cancelled')
        .reduce((sum, b) => sum + Number(b.total_amount) + Number(b.overtime_fee || 0), 0)
        .toFixed(2)
    );
    const overtimeTotal = Number(
      bookings
        .filter(b => b.status !== 'cancelled')
        .reduce((sum, b) => sum + Number(b.overtime_fee || 0), 0)
        .toFixed(2)
    );

    return {
      facilities: store.facilities,
      activeFacilityId,
      zones,
      slots,
      counts,
      revenue,
      overtimeTotal,
      bookings,
      logs
    };
  }

  calculateFee(zoneId, hours, promo) {
    const store = this.load();
    const zone = store.zones.find(z => z.zone_id === zoneId);
    if (!zone) return { error: 'Zone not found', statusCode: 404 };
    const parsedHours = parseInt(hours, 10);
    if (Number.isNaN(parsedHours)) return { error: 'Invalid hours value', statusCode: 400 };
    const breakdown = calculateFeeBreakdown(zone.hourly_rate, parsedHours, promo, zone.vehicle_type);
    return { statusCode: 200, data: { zone_id: zoneId, zone_name: zone.zone_name, ...breakdown } };
  }

  listBookings({ facilityId = '', status = '', q = '' } = {}) {
    const store = this.load();
    let list = store.bookings.slice();
    if (facilityId) list = list.filter(b => b.facility_id === facilityId);
    if (status) list = list.filter(b => b.status === status);
    if (q) {
      const needle = q.trim().toLowerCase();
      list = list.filter(b =>
        b.pass_code.toLowerCase().includes(needle) ||
        b.vehicle_number.toLowerCase().includes(needle) ||
        b.driver_name.toLowerCase().includes(needle) ||
        b.phone.toLowerCase().includes(needle)
      );
    }
    list.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    return { bookings: list.map(b => this.enrichBooking(store, b)) };
  }

  getBooking(passCode) {
    const store = this.load();
    const code = String(passCode || '').trim().toUpperCase();
    const booking = store.bookings.find(b => b.pass_code === code);
    if (!booking) return { error: 'Digital pass not found', statusCode: 404 };
    return { statusCode: 200, data: { booking: this.enrichBooking(store, booking) } };
  }

  createBooking(payload) {
    const store = this.load();
    const slotId = String(payload.slot_id || '').trim();
    const driverName = String(payload.driver_name || '').trim();
    const phone = String(payload.phone || '').replace(/\s+/g, '');
    const vehicleNumber = String(payload.vehicle_number || '').trim().toUpperCase();
    const promoCode = String(payload.promo_code || '').trim().toUpperCase();
    const bookedHours = parseInt(payload.booked_hours, 10);

    if (!slotId || !driverName || !phone || !vehicleNumber) {
      return { error: 'All required booking fields must be filled', statusCode: 400 };
    }
    if (!/^\d{10}$/.test(phone)) {
      return { error: 'Please enter a valid 10-digit mobile number', statusCode: 400 };
    }
    if (Number.isNaN(bookedHours) || bookedHours < 1 || bookedHours > 24) {
      return { error: 'Duration must be between 1 and 24 hours', statusCode: 400 };
    }

    const slot = store.slots.find(s => s.slot_id === slotId);
    if (!slot) return { error: 'Selected parking slot does not exist', statusCode: 404 };
    if (slot.status !== 'available') {
      return { error: `Slot ${slot.slot_code} is currently ${slot.status}`, statusCode: 409 };
    }

    const zone = store.zones.find(z => z.zone_id === slot.zone_id);
    const fees = calculateFeeBreakdown(zone.hourly_rate, bookedHours, promoCode, zone.vehicle_type);
    const bookingId = store.nextBookingId++;
    const passCode = `PK-2026-${1000 + bookingId}`;
    const now = new Date();
    const expectedExit = new Date(now.getTime() + bookedHours * 3600000);

    const booking = {
      booking_id: bookingId,
      pass_code: passCode,
      facility_id: slot.facility_id,
      zone_id: slot.zone_id,
      slot_id: slotId,
      driver_name: driverName,
      phone,
      vehicle_number: vehicleNumber,
      vehicle_type: zone.vehicle_type,
      booked_hours: bookedHours,
      hourly_rate: fees.hourly_rate,
      promo_code: fees.promo_code,
      discount_amount: fees.discount_amount,
      base_fee: fees.base_fee,
      tax_amount: fees.tax_amount,
      overtime_fee: 0,
      total_amount: fees.total_amount,
      status: 'reserved',
      scheduled_entry: now.toISOString(),
      actual_entry_time: null,
      expected_exit_time: expectedExit.toISOString(),
      actual_exit_time: null,
      created_at: now.toISOString()
    };

    slot.status = 'reserved';
    store.bookings.push(booking);
    store.logs.push({
      log_id: store.nextLogId++,
      facility_id: slot.facility_id,
      pass_code: passCode,
      slot_id: slotId,
      event_type: 'BOOKED',
      details: `Slot ${slot.slot_code} pre-booked by ${driverName} (${vehicleNumber}) for ${bookedHours}h`,
      created_at: now.toISOString()
    });
    this.save(store);

    return { statusCode: 201, data: { booking: this.enrichBooking(store, booking) } };
  }

  gateCheckin(passCode) {
    const store = this.load();
    const code = String(passCode || '').trim().toUpperCase();
    if (!code) return { error: 'Pass code is required', statusCode: 400 };
    const booking = store.bookings.find(b => b.pass_code === code);
    if (!booking) return { error: `Pass ${code} not found`, statusCode: 404 };
    if (booking.status !== 'reserved') {
      return { error: `Pass ${code} cannot check in (status: ${booking.status})`, statusCode: 409 };
    }

    const now = new Date();
    booking.status = 'active';
    booking.actual_entry_time = now.toISOString();
    booking.expected_exit_time = new Date(now.getTime() + booking.booked_hours * 3600000).toISOString();

    const slot = store.slots.find(s => s.slot_id === booking.slot_id);
    if (slot) slot.status = 'occupied';

    store.logs.push({
      log_id: store.nextLogId++,
      facility_id: booking.facility_id,
      pass_code: code,
      slot_id: booking.slot_id,
      event_type: 'CHECK_IN',
      details: `Gate Entry verified for ${booking.vehicle_number}`,
      created_at: now.toISOString()
    });
    this.save(store);
    return { statusCode: 200, data: { booking: this.enrichBooking(store, booking) } };
  }

  gateCheckout(passCode, simulatedExtraHours = 0) {
    const store = this.load();
    const code = String(passCode || '').trim().toUpperCase();
    if (!code) return { error: 'Pass code is required', statusCode: 400 };
    const booking = store.bookings.find(b => b.pass_code === code);
    if (!booking) return { error: `Pass ${code} not found`, statusCode: 404 };
    if (booking.status !== 'active') {
      return { error: `Pass ${code} must be active to check out (status: ${booking.status})`, statusCode: 409 };
    }

    const zone = store.zones.find(z => z.zone_id === booking.zone_id) || { overtime_rate: booking.hourly_rate * 1.5 };
    const now = new Date();
    let extraHours = Math.max(0, parseInt(simulatedExtraHours, 10) || 0);
    if (extraHours === 0 && booking.expected_exit_time) {
      const exp = new Date(booking.expected_exit_time).getTime();
      if (now.getTime() > exp) {
        extraHours = Math.ceil((now.getTime() - exp) / 3600000);
      }
    }

    const overtimeFee = calculateOvertimeFee(zone.overtime_rate, extraHours);
    booking.status = 'completed';
    booking.actual_exit_time = now.toISOString();
    booking.overtime_fee = overtimeFee;

    const slot = store.slots.find(s => s.slot_id === booking.slot_id);
    if (slot) slot.status = 'available';

    store.logs.push({
      log_id: store.nextLogId++,
      facility_id: booking.facility_id,
      pass_code: code,
      slot_id: booking.slot_id,
      event_type: 'CHECK_OUT',
      details: `Gate Exit processed for ${booking.vehicle_number} (Overtime: INR ${overtimeFee.toFixed(2)})`,
      created_at: now.toISOString()
    });
    this.save(store);
    return { statusCode: 200, data: { booking: this.enrichBooking(store, booking) } };
  }

  cancelBooking(passCode) {
    const store = this.load();
    const code = String(passCode || '').trim().toUpperCase();
    const booking = store.bookings.find(b => b.pass_code === code);
    if (!booking) return { error: `Pass ${code} not found`, statusCode: 404 };
    if (booking.status !== 'reserved') {
      return { error: `Only reserved passes can be cancelled (current: ${booking.status})`, statusCode: 409 };
    }

    booking.status = 'cancelled';
    const slot = store.slots.find(s => s.slot_id === booking.slot_id);
    if (slot) slot.status = 'available';

    store.logs.push({
      log_id: store.nextLogId++,
      facility_id: booking.facility_id,
      pass_code: code,
      slot_id: booking.slot_id,
      event_type: 'CANCELLED',
      details: `Reservation ${code} cancelled and bay released`,
      created_at: new Date().toISOString()
    });
    this.save(store);
    return { statusCode: 200, data: { booking: this.enrichBooking(store, booking) } };
  }

  toggleMaintenance(slotId) {
    const store = this.load();
    const slot = store.slots.find(s => s.slot_id === slotId);
    if (!slot) return { error: 'Slot not found', statusCode: 404 };
    if (slot.status === 'reserved' || slot.status === 'occupied') {
      return { error: `Cannot toggle maintenance while slot is ${slot.status}`, statusCode: 409 };
    }

    slot.status = slot.status === 'available' ? 'maintenance' : 'available';
    store.logs.push({
      log_id: store.nextLogId++,
      facility_id: slot.facility_id,
      pass_code: null,
      slot_id: slotId,
      event_type: slot.status === 'maintenance' ? 'MAINTENANCE_ON' : 'MAINTENANCE_OFF',
      details: `Slot ${slot.slot_code} marked as ${slot.status}`,
      created_at: new Date().toISOString()
    });
    this.save(store);
    return { statusCode: 200, data: { slot } };
  }

  resetDemo() {
    const fresh = createInitialStore();
    this.save(fresh);
    return { status: 'reset' };
  }
}

module.exports = {
  ParkEaseEngine,
  calculateFeeBreakdown,
  calculateOvertimeFee
};
