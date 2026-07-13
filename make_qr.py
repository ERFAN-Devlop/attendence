"""
serve.py
--------
The Python part of this project: serves the website/ folder over your
laptop's local network, and generates a QR code that opens it — scan that
QR once from your phone to load the attendance app, no typing in URLs.

From then on, everything (scanning student ID cards, storing attendance)
happens on the phone, in that browser — this script's only job is getting
you from "laptop" to "site open on phone" via one scan.

Usage:
    python serve.py
    python serve.py --port 8080
"""

import argparse
import http.server
import functools
import socket
import socketserver
import sys
import webbrowser
from pathlib import Path

import qrcode

WEBSITE_DIR = Path(__file__).parent / "website"
QR_OUTPUT = Path(__file__).parent / "site_qr.png"


def get_lan_ip() -> str:
    """Best-effort guess at this machine's LAN IP (the one your phone can
    actually reach, as opposed to 127.0.0.1)."""
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        # Doesn't actually send anything — just asks the OS which local
        # interface/IP it would use to reach an external address.
        s.connect(("8.8.8.8", 80))
        return s.getsockname()[0]
    except OSError:
        return "127.0.0.1"
    finally:
        s.close()


def make_qr(url: str, out_path: Path) -> None:
    img = qrcode.make(url)
    img.save(out_path)


def print_terminal_qr(url: str) -> None:
    qr = qrcode.QRCode(border=1)
    qr.add_data(url)
    qr.make()
    qr.print_ascii(invert=True)


def main():
    parser = argparse.ArgumentParser(description="Serve the attendance website and QR-link your phone to it.")
    parser.add_argument("--port", type=int, default=8000, help="Port to serve on (default: 8000)")
    parser.add_argument("--no-open", action="store_true", help="Don't auto-open the QR image on the laptop")
    args = parser.parse_args()

    if not WEBSITE_DIR.exists():
        print(f"Couldn't find the website/ folder next to this script ({WEBSITE_DIR}).")
        sys.exit(1)

    ip = get_lan_ip()
    url = f"http://{ip}:{args.port}/index.html"

    make_qr(url, QR_OUTPUT)

    print("=" * 60)
    print("  ScanIn — attendance site is up")
    print("=" * 60)
    print(f"  URL:        {url}")
    print(f"  QR saved:   {QR_OUTPUT}")
    print()
    print("  Scan this from your phone (same Wi-Fi as this laptop):")
    print()
    print_terminal_qr(url)
    print()
    print("  Camera scanning on the phone needs the page to count as a")
    print("  'secure' origin. Plain http:// on a LAN address usually gets")
    print("  blocked for camera access — if that happens on your phone's")
    print("  Chrome, the easiest fix (for personal/LAN use) is:")
    print(f"    chrome://flags/#unsafely-treat-insecure-origin-as-secure")
    print(f"    -> add: {url.rsplit('/', 1)[0]}")
    print("    -> set the flag to Enabled, relaunch Chrome, then open the link.")
    print("  See README.md for this in more detail, plus HTTPS alternatives.")
    print()
    print("  Press Ctrl+C to stop the server.")
    print("=" * 60)

    if not args.no_open:
        try:
            webbrowser.open(QR_OUTPUT.resolve().as_uri())
        except Exception:
            pass  # not fatal — the terminal QR and saved file are enough

    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(WEBSITE_DIR))
    with socketserver.TCPServer(("0.0.0.0", args.port), handler) as httpd:
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nStopped.")


if __name__ == "__main__":
    main()
