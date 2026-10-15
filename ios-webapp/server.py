"""
Lightweight HTTP server for the iOS / iPhone Accounting Assistant Web App.
Binds to 0.0.0.0 so you can open it on your iPhone over Wi-Fi or preview in browser.
"""

import http.server
import os
import socket
import socketserver
import sys
from pathlib import Path

PORT = int(os.environ.get("PORT", "8080"))
WEB_DIR = Path(__file__).resolve().parent


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(WEB_DIR), **kwargs)

    def end_headers(self):
        # Allow embedding and cross-origin access for smooth preview & PWA caching
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()


def get_local_ip() -> str:
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return "127.0.0.1"


def main() -> None:
    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer(("0.0.0.0", PORT), Handler) as httpd:
        local_ip = get_local_ip()
        print("============================================================")
        print("🍏 Accounting Assistant — iOS / iPhone Web App Server")
        print(f"   Local Browser URL : http://localhost:{PORT}")
        print(f"   iPhone Wi-Fi URL  : http://{local_ip}:{PORT}")
        print("============================================================")
        sys.stdout.flush()
        httpd.serve_forever()


if __name__ == "__main__":
    main()
