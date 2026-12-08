"""Server statis lokal untuk uji. python serve.py PORT ISOLASI(0/1) FOLDER
ISOLASI=1 mengirim header COOP/COEP seperti public/_headers di Cloudflare."""
import http.server, sys, functools
class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        if ISOLATE:
            self.send_header('Cross-Origin-Opener-Policy', 'same-origin')
            self.send_header('Cross-Origin-Embedder-Policy', 'require-corp')
        super().end_headers()
    def log_message(self, *a): pass
port = int(sys.argv[1]); ISOLATE = sys.argv[2] == '1'; root = sys.argv[3]
http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(H, directory=root)).serve_forever()
