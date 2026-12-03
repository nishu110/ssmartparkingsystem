# ParkEase — Smart Parking Slot Booking & Management System

Real-time parking availability tracker for **Malls** and **Campuses** where drivers can pre-book parking bays, compute itemized hourly fees (with promo/campus codes and 18% GST), and generate printable QR Digital Entry/Exit Passes.

## Tech Stack
- **Frontend:** HTML5, CSS3, Vanilla JavaScript (zero external CDN dependencies)
- **Primary Backend:** Python (Flask) + MySQL (`backend/` + `database/schema.sql`)
- **Local Preview & Vercel Serverless Fallback:** Node.js (`server.js` + `api/index.js` + `vercel.json`)

## Project Structure
```text
parkease-smart-parking/
├── api/
│   └── index.js                # Vercel serverless API handler
├── backend/
│   ├── app.py                  # Flask REST API & static file server
│   ├── config.py               # MySQL & app config via env vars
│   ├── db.py                   # MySQL connection pool helper
│   ├── pricing.py              # Hourly fee, discount, GST & overtime engine
│   ├── seed.py                 # Full Mall + Campus demo seed helper
│   └── requirements.txt        # Flask, mysql-connector-python, python-dotenv
├── database/
│   └── schema.sql              # MySQL 8.0+ relational schema & initial seed
├── frontend/
│   ├── index.html              # Driver Booking Portal & Digital Pass modal
│   ├── admin.html              # Gatekeeper Terminal, Maintenance Grid & Audit Log
│   ├── css/style.css           # Responsive + Print-ready Pass styles
│   └── js/
│       ├── qr.js               # Deterministic SVG QR generator & helpers
│       ├── app.js              # Driver portal & live tracker logic
│       └── admin.js            # Gatekeeper & Admin operations logic
├── lib/
│   ├── parkeaseEngine.js       # Shared JS parking & pricing engine
│   └── apiRouter.js            # Shared API dispatcher
├── server.js                   # Zero-dependency Node.js local preview server
├── package.json
└── vercel.json                 # Vercel static + serverless routing config
```

## Option 1: Run Locally with Node.js (No Python/MySQL Required)
```bash
node server.js
```
Open:
- Driver Portal: `http://localhost:3050`
- Admin & Gatekeeper Terminal: `http://localhost:3050/admin.html`

## Option 2: Run with Python (Flask) + MySQL
1. Import the schema into MySQL:
   ```bash
   mysql -u root -p < database/schema.sql
   ```
2. Install Python dependencies and start Flask:
   ```bash
   cd backend
   pip install -r requirements.txt
   python app.py
   ```
3. Optionally call `POST /api/demo/reset` to populate the full 42-bay Mall + Campus dataset.

## Option 3: Deploy to Vercel (Fixes `404: NOT_FOUND`)
`vercel.json` routes `/` and static assets directly to `frontend/` and `/api/*` to the serverless function `api/index.js`, so deploying this folder directly to Vercel works out of the box without a `404: NOT_FOUND` error.
