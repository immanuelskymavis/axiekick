#!/usr/bin/env python3
"""Local test server that tells the browser never to cache.

python3 -m http.server sends no Cache-Control, so browsers keep the old
index.html after a rebuild and you keep testing a stale game.

    python3 sharks-fighter/tools/serve.py [port]    # default 8131
"""
import functools
import http.server
import os
import sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')


class NoCache(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store, must-revalidate')
        self.send_header('Expires', '0')
        super().end_headers()


port = int(sys.argv[1]) if len(sys.argv) > 1 else 8131
handler = functools.partial(NoCache, directory=ROOT)
print(f'Sharks Fighter on http://localhost:{port}/ (no cache)')
http.server.ThreadingHTTPServer(('', port), handler).serve_forever()
