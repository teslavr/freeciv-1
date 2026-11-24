#!/usr/bin/env python3
"""Serves design/prototype.html and the scripts under design/ for local testing."""
import http.server
import pathlib

PAGE = pathlib.Path(__file__).resolve().parent.parent / "design" / "prototype.html"


class Handler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        extra = (PAGE.parent / self.path.lstrip("/")).resolve()
        if self.path.endswith((".js", ".png")) and PAGE.parent in extra.parents:
            # ui-test.js, the helper scripts next to the sketches, and the sheets of sprites/
            if not extra.is_file():
                self.send_error(404)
                return
            body = extra.read_bytes()
            kind = "image/png" if self.path.endswith(".png") else "text/javascript; charset=utf-8"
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
