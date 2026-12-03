-- ParkEase — Smart Parking Slot Booking & Management System
-- MySQL 8.0+ Relational Database Schema

CREATE DATABASE IF NOT EXISTS parkease_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE parkease_db;

-- 1. Facilities (Malls & Campuses)
CREATE TABLE IF NOT EXISTS facilities (
    facility_id VARCHAR(20) PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    facility_type ENUM('Mall', 'Campus') NOT NULL,
    location VARCHAR(160) NOT NULL,
    open_hours VARCHAR(60) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. Parking Zones
CREATE TABLE IF NOT EXISTS zones (
    zone_id VARCHAR(20) PRIMARY KEY,
    facility_id VARCHAR(20) NOT NULL,
    zone_name VARCHAR(120) NOT NULL,
    vehicle_type ENUM('4-Wheeler', '2-Wheeler', 'EV') NOT NULL,
    hourly_rate DECIMAL(8, 2) NOT NULL,
    overtime_rate DECIMAL(8, 2) NOT NULL,
    floor_label VARCHAR(50) NOT NULL,
    description VARCHAR(255),
    FOREIGN KEY (facility_id) REFERENCES facilities(facility_id) ON DELETE CASCADE
);

-- 3. Parking Slots
CREATE TABLE IF NOT EXISTS parking_slots (
    slot_id VARCHAR(20) PRIMARY KEY,
    facility_id VARCHAR(20) NOT NULL,
    zone_id VARCHAR(20) NOT NULL,
    slot_code VARCHAR(16) NOT NULL,
    status ENUM('available', 'reserved', 'occupied', 'maintenance') NOT NULL DEFAULT 'available',
    has_ev_charger BOOLEAN NOT NULL DEFAULT FALSE,
    is_accessible BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (facility_id) REFERENCES facilities(facility_id) ON DELETE CASCADE,
    FOREIGN KEY (zone_id) REFERENCES zones(zone_id) ON DELETE CASCADE,
    UNIQUE KEY uq_facility_slot (facility_id, slot_code)
);

-- 4. Bookings & Digital Entry/Exit Passes
CREATE TABLE IF NOT EXISTS bookings (
    booking_id INT AUTO_INCREMENT PRIMARY KEY,
    pass_code VARCHAR(24) NOT NULL UNIQUE,
    facility_id VARCHAR(20) NOT NULL,
    zone_id VARCHAR(20) NOT NULL,
    slot_id VARCHAR(20) NOT NULL,
    driver_name VARCHAR(120) NOT NULL,
    phone VARCHAR(20) NOT NULL,
    vehicle_number VARCHAR(24) NOT NULL,
    vehicle_type ENUM('4-Wheeler', '2-Wheeler', 'EV') NOT NULL,
    booked_hours INT NOT NULL,
    hourly_rate DECIMAL(8, 2) NOT NULL,
    promo_code VARCHAR(32) NULL,
    discount_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    base_fee DECIMAL(10, 2) NOT NULL,
    tax_amount DECIMAL(10, 2) NOT NULL,
    overtime_fee DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    total_amount DECIMAL(10, 2) NOT NULL,
    status ENUM('reserved', 'active', 'completed', 'cancelled') NOT NULL DEFAULT 'reserved',
    scheduled_entry TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    actual_entry_time TIMESTAMP NULL,
    expected_exit_time TIMESTAMP NULL,
    actual_exit_time TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (facility_id) REFERENCES facilities(facility_id),
    FOREIGN KEY (zone_id) REFERENCES zones(zone_id),
    FOREIGN KEY (slot_id) REFERENCES parking_slots(slot_id),
    INDEX idx_bookings_status (status),
    INDEX idx_bookings_facility (facility_id)
);

-- 5. Gatekeeper & System Audit Logs
CREATE TABLE IF NOT EXISTS gate_logs (
    log_id INT AUTO_INCREMENT PRIMARY KEY,
    facility_id VARCHAR(20) NOT NULL,
    pass_code VARCHAR(24) NULL,
    slot_id VARCHAR(20) NULL,
    event_type ENUM('BOOKED', 'CHECK_IN', 'CHECK_OUT', 'CANCELLED', 'MAINTENANCE_ON', 'MAINTENANCE_OFF') NOT NULL,
    details VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (facility_id) REFERENCES facilities(facility_id) ON DELETE CASCADE
);

-- Seed Facilities
INSERT INTO facilities (facility_id, name, facility_type, location, open_hours) VALUES
('FAC-MALL', 'MetroMall Central', 'Mall', 'Sector 18, City Center', '08:00 AM - 11:30 PM'),
('FAC-CAMPUS', 'TechVista University Campus', 'Campus', 'Knowledge Park Phase II', '24 Hours (Gate A & B)');

-- Seed Zones
INSERT INTO zones (zone_id, facility_id, zone_name, vehicle_type, hourly_rate, overtime_rate, floor_label, description) VALUES
('Z-MALL-4W', 'FAC-MALL', 'Level G — Retail Car Plaza', '4-Wheeler', 50.00, 75.00, 'Ground Floor', 'Direct access to Atrium & Food Court elevators'),
('Z-MALL-2W', 'FAC-MALL', 'Basement 1 — Express Two-Wheeler', '2-Wheeler', 20.00, 30.00, 'Basement B1', 'Covered helmet-locker bays near North Gate'),
('Z-MALL-EV', 'FAC-MALL', 'Level G — GreenCharge EV Hub', 'EV', 70.00, 95.00, 'Ground East', '60kW DC fast-charging bays with digital metering'),
('Z-CAMP-4W', 'FAC-CAMPUS', 'North Gate — Faculty & Visitor Lot', '4-Wheeler', 30.00, 45.00, 'Surface Lot A', 'Shaded bays near Admin & Auditorium Block'),
('Z-CAMP-2W', 'FAC-CAMPUS', 'West Wing — Student Two-Wheeler Bay', '2-Wheeler', 10.00, 20.00, 'Surface Lot B', 'High-capacity student parking near Library'),
('Z-CAMP-EV', 'FAC-CAMPUS', 'Innovation Hub — Campus EV Bay', 'EV', 40.00, 60.00, 'Tech Block C', 'Smart solar-assisted EV charging slots');

-- Seed Slots (sample subset; backend seeds full grid)
INSERT INTO parking_slots (slot_id, facility_id, zone_id, slot_code, status, has_ev_charger, is_accessible) VALUES
('M4-01', 'FAC-MALL', 'Z-MALL-4W', 'A1', 'available', FALSE, TRUE),
('M4-02', 'FAC-MALL', 'Z-MALL-4W', 'A2', 'occupied', FALSE, FALSE),
('M4-03', 'FAC-MALL', 'Z-MALL-4W', 'A3', 'reserved', FALSE, FALSE),
('M4-04', 'FAC-MALL', 'Z-MALL-4W', 'A4', 'available', FALSE, FALSE),
('M2-01', 'FAC-MALL', 'Z-MALL-2W', 'B1', 'available', FALSE, FALSE),
('M2-02', 'FAC-MALL', 'Z-MALL-2W', 'B2', 'occupied', FALSE, FALSE),
('ME-01', 'FAC-MALL', 'Z-MALL-EV', 'E1', 'available', TRUE, TRUE),
('ME-02', 'FAC-MALL', 'Z-MALL-EV', 'E2', 'maintenance', TRUE, FALSE),
('C4-01', 'FAC-CAMPUS', 'Z-CAMP-4W', 'N1', 'available', FALSE, TRUE),
('C4-02', 'FAC-CAMPUS', 'Z-CAMP-4W', 'N2', 'occupied', FALSE, FALSE),
('C2-01', 'FAC-CAMPUS', 'Z-CAMP-2W', 'W1', 'available', FALSE, FALSE),
('CE-01', 'FAC-CAMPUS', 'Z-CAMP-EV', 'V1', 'available', TRUE, FALSE);
