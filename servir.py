# Servidor local para probar la web: py servir.py  →  http://localhost:5500
# A diferencia de "py -m http.server", le pide al navegador que no guarde
# copias viejas de los archivos, así cada cambio se ve al recargar.
import http.server
import os

os.chdir(os.path.dirname(os.path.abspath(__file__)))


class SinCache(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()


print('FINOLLIS en http://localhost:5500  (Ctrl+C para cortar)')
http.server.ThreadingHTTPServer(('', 5500), SinCache).serve_forever()
