# ScanIn — QR Attendance

**Python is the main part of this project.** Run `serve.py` on your
laptop — it starts a small local web server and prints/saves a QR code.
Scan that QR from your phone once, and it opens the attendance site.
From there, the site reads the barcode already printed on your real
college ID card — nothing to generate or print for that part — and every
scan is stored right there on your phone.

## Setup

```bash
pip install -r requirements.txt
```

## 1. Run the Python server

```bash
python serve.py
```

This will:
- work out your laptop's local network address,
- start serving the `website/` folder from it,
- generate a QR code for that address (saved as `site_qr.png`, and also
  printed straight in the terminal so you don't even need to open the
  image file),
- try to open the saved QR image automatically so it's on your screen.

```bash
python serve.py --port 8080     # use a different port
python serve.py --no-open       # don't auto-open the QR image
```

## 2. Scan the QR from your phone

Your phone needs to be on the **same Wi-Fi network** as the laptop.
Point any camera/QR app at the code shown in your terminal (or in
`site_qr.png`) — it opens the attendance site in your phone's browser.

### About camera permissions on the phone

Once the site is open on your phone, the **Scan** tab needs camera
access to read student ID barcodes — and browsers only allow camera
access on a "secure" page (`https://`, or `localhost`). A plain
`http://192.168.x.x:8000` address (which is what scanning the QR gives
you) usually **won't** get camera permission by default. `serve.py`
prints a fix for this when it starts, and it's also here:

- **Quick fix for personal/LAN use (Chrome on Android):** go to
  `chrome://flags/#unsafely-treat-insecure-origin-as-secure`, add the
  exact address `serve.py` printed (e.g. `http://192.168.1.42:8000`),
  set the flag to **Enabled**, and relaunch Chrome. This tells Chrome to
  treat that one specific address as secure — safe for a device on your
  own network, and exactly what this flag exists for.
- **If you'd rather avoid browser flags:** tunnel the local server
  through something that gives you a real `https://` link instead —
  `ngrok http 8000` is the fastest way (free tier is enough), then scan a
  QR built from the `https://...ngrok...` URL it gives you rather than
  the one `serve.py` generates.

## 3. Register students (once)

On the **Students** tab, register each student one at a time — name +
the ID printed on their card. Type it in, or tap "Scan ID card to fill
this in" to read it straight off the card with the camera instead.

## 4. Take attendance

On the **Scan** tab, hold up a student's ID card:
- ✅ green — marked present, logged with today's date and time
- ⚠️ yellow — already marked present today
- ❌ red — card isn't registered

The scanner reads the common barcode formats found on ID cards (Code
128, Code 39, PDF417, Data Matrix, QR, and a few others) — not just QR —
using the browser's built-in `BarcodeDetector`, no external library.

## 5. Check records

The **Records** tab shows attendance % per student, a date picker,
search, a low-attendance alert (default under 75%, adjustable), and
**Export attendance.csv**.

## Where the data lives

Everything — roster and attendance — is stored in your **phone's**
browser (`localStorage`), since that's where the site is actually being
used from. `serve.py` on the laptop is just the door that gets you there;
it doesn't store or see any attendance data itself. Practically:
- One phone doing all the scanning builds one clean history.
- Different phones scanning independently each get their own separate
  local history — nothing syncs between devices.
- Clearing that phone's browser data wipes the history — export to CSV
  if you want to keep a copy.
- `serve.py` needs to keep running (laptop on, terminal open) for as long
  as you're using the site, since it's what's serving the page to your
  phone.

## Project structure

```
qr_attendance/
├── serve.py            # the Python part: local server + entry QR code
├── requirements.txt
├── site_qr.png          # generated each run — the QR your phone scans
└── website/
    ├── index.html        # Scan / Students / Records
    ├── shared.js           # storage helpers + barcode format list
    ├── script.js            # camera scanning, registration, records
    └── style.css
```

## If you want it synced across multiple scanning phones

Right now attendance only accumulates on whichever phone is doing the
scanning. If you want several people scanning on different phones to all
feed into one shared, synced list, that needs the laptop's Python server
to actually receive and store the scans centrally, rather than just
serving static files — a bigger change, happy to build it if you need it.
