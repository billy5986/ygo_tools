#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Yu-Gi-Oh! 線上工具 & ygopro-core (ocgcore.wasm) 本地對戰伺服器
確保 Windows 環境下 .wasm 與 ES Module (.js/.mjs) 擁有正確 MIME Type，並支援多執行緒載入。
"""
import http.server
import os
import socket
import sys
import threading
import time
import webbrowser

def _parse_port_arg(argv):
    for arg in argv[1:]:
        if arg.isdigit():
            return int(arg)
    return 8765


PORT = _parse_port_arg(sys.argv)
HOST = "127.0.0.1"
ROOT_DIR = os.path.dirname(os.path.abspath(__file__))


class YgoHttpRequestHandler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        "": "application/octet-stream",
        ".html": "text/html; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".js": "application/javascript; charset=utf-8",
        ".mjs": "application/javascript; charset=utf-8",
        ".json": "application/json; charset=utf-8",
        ".wasm": "application/wasm",
        ".lua": "text/plain; charset=utf-8",
        ".conf": "text/plain; charset=utf-8",
        ".svg": "image/svg+xml",
        ".png": "image/png",
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".webp": "image/webp",
    }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT_DIR, **kwargs)

    def do_GET(self):
        if self.path == "/favicon.ico" and not os.path.exists(os.path.join(ROOT_DIR, "favicon.ico")):
            self.send_response(204)
            self.end_headers()
            return
        super().do_GET()

    def end_headers(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()


def is_port_in_use(host: str, port: int) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.settimeout(0.4)
        return s.connect_ex((host, port)) == 0


def main():
    no_open = "--no-open" in sys.argv
    url = f"http://{HOST}:{PORT}/index.html"

    if is_port_in_use(HOST, PORT):
        print(f"[YGO Server] 偵測到伺服器已在執行中：{url}")
        if not no_open:
            webbrowser.open(url)
        return

    server = http.server.ThreadingHTTPServer((HOST, PORT), YgoHttpRequestHandler)
    print("=" * 60)
    print("  Yu-Gi-Oh! Master Duel (ygopro-core.wasm) 本地對戰伺服器")
    print(f"  網址：{url}")
    print("  請保持此視窗開啟；關閉視窗即可停止本地伺服器。")
    print("=" * 60)

    if not no_open:
        threading.Thread(
            target=lambda: (time.sleep(0.6), webbrowser.open(url)),
            daemon=True,
        ).start()

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n[YGO Server] 伺服器已關閉。")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
