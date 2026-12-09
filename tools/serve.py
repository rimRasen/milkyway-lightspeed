"""Serve the app locally:  python tools/serve.py  then open http://localhost:8000

A plain file server with the right content types for JavaScript modules (which some Windows setups get wrong).
"""
import http.server, os, socketserver, sys

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
WEB = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'web')


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                      '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json',
                      '.bin': 'application/octet-stream', '.html': 'text/html', '': 'application/octet-stream'}

    def __init__(self, *a, **k):
        super().__init__(*a, directory=WEB, **k)


socketserver.TCPServer.allow_reuse_address = True
with socketserver.TCPServer(('127.0.0.1', PORT), Handler) as httpd:
    print(f'Milky Way Lightspeed: http://localhost:{PORT}  (Ctrl+C to stop)')
    httpd.serve_forever()
