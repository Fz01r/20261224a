#!/usr/bin/env python3
"""Serve CS Pro DB locally so the PWA can be installed and tested.

Examples:
    python scripts/serve_pwa.py
    python scripts/serve_pwa.py --port 8080
    python scripts/serve_pwa.py --host 0.0.0.0 --port 8080

Service workers require a secure context. `localhost` is treated as secure by
Chrome/Edge/Safari, but a LAN address over plain HTTP is not. For installation
on a real phone, deploy the folder to an HTTPS static host (GitHub Pages,
Cloudflare Pages, Netlify, etc.).
"""
from __future__ import annotations

import argparse
import http.server
import mimetypes
import socketserver
import ssl
from pathlib import Path

PROJECT = Path(__file__).resolve().parent.parent

mimetypes.add_type("application/manifest+json", ".webmanifest")
mimetypes.add_type("text/javascript", ".js")
mimetypes.add_type("image/webp", ".webp")


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(PROJECT), **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()


class Server(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True


def main():
    parser = argparse.ArgumentParser(description="Serve CS Pro DB for PWA installation.")
    parser.add_argument("--host", default="127.0.0.1", help="Bind address (default: 127.0.0.1)")
    parser.add_argument("--port", type=int, default=8080, help="Port (default: 8080)")
    parser.add_argument("--cert", help="Optional PEM certificate for HTTPS")
    parser.add_argument("--key", help="Optional PEM private key for HTTPS")
    args = parser.parse_args()

    if bool(args.cert) != bool(args.key):
        parser.error("--cert and --key must be provided together")

    server = Server((args.host, args.port), Handler)
    scheme = "http"
    if args.cert:
        context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        context.load_cert_chain(args.cert, args.key)
        server.socket = context.wrap_socket(server.socket, server_side=True)
        scheme = "https"

    host_for_url = "localhost" if args.host in ("127.0.0.1", "0.0.0.0") else args.host
    print(f"CS Pro DB: {scheme}://{host_for_url}:{args.port}/", flush=True)
    if scheme == "http" and args.host != "127.0.0.1":
        print("Plain HTTP on a LAN address is browsing-only; PWA installation needs HTTPS.", flush=True)
    print("Press Ctrl+C to stop.", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
