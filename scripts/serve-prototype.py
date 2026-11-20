#!/usr/bin/env python3
"""Serves design/prototype.html and the scripts under design/ for local testing."""
import http.server
import pathlib

PAGE = pathlib.Path(__file__).resolve().parent.parent / "design" / "prototype.html"


class Handler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        extra = (PAGE.parent / self.path.lstrip("/")).resolve()
        if self.path.endswith(".js") and PAGE.parent in extra.parents and extra.is_file():
            # ui-test.js and the helper scripts next to the sketches
            body = extra.read_bytes()
            kind = "text/javascript; charset=utf-8"
        else:
            body = PAGE.read_bytes()
            kind = "text/html; charset=utf-8"
        self.send_response(200)
        self.send_header("Content-Type", kind)
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):
        pass


http.server.ThreadingHTTPServer(("127.0.0.1", 8765), Handler).serve_forever()
