"""Servidor local de Quisqueya Dugout V6 para la carpeta extraída."""
from argparse import ArgumentParser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import os
import socket
import webbrowser

ROOT = Path(__file__).resolve().parent
HOST,PORT='127.0.0.1',8269
BLOCK = '19'
TITLE = f'Quisqueya Dugout V6 — Bloque {BLOCK}'
REQUIRED_FILES = (
    'index.html',
    'js/ui/app.js',
    'data/catalogo_v6_base.json',
    'data/approved/decisiones_protegidas.json',
)


class LocalServer(ThreadingHTTPServer):
    def server_bind(self):
        if os.name == 'nt':
            self.allow_reuse_address = False
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()


class NoCacheHandler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript',
                      '.mjs': 'text/javascript', '.webmanifest': 'application/manifest+json',
                      '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json'}

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0')
        self.send_header('Pragma', 'no-cache')
        self.send_header('Expires', '0')
        self.send_header('X-Quisqueya-Bloque', BLOCK)
        super().end_headers()

    def do_GET(self):
        if self.path.split('?', 1)[0] != '/verificar-bloque':
            return super().do_GET()
        body = (TITLE + '\n').encode('utf-8')
        self.send_response(200)
        self.send_header('Content-Type', 'text/plain; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)


def main():
    parser = ArgumentParser(description=TITLE)
    parser.add_argument('--sin-navegador', action='store_true', help='inicia el servidor y muestra la dirección local')
    parser.add_argument('--desarrollo', action='store_true', help='abre las herramientas de desarrollo')
    options = parser.parse_args()

    missing = [name for name in REQUIRED_FILES if not (ROOT / name).is_file()]
    if missing:
        print('La carpeta está incompleta. Extrae todos los archivos del ZIP y abre el BAT de esa carpeta.', flush=True)
        print('Archivos que faltan:', ', '.join(missing), flush=True)
        return 1

    handler = partial(NoCacheHandler, directory=str(ROOT))
    try:
        server = LocalServer((HOST, PORT), handler)
    except OSError as error:
        print(f'{TITLE} no pudo usar el puerto {PORT}: {error}', flush=True)
        print('Si tienes otra versión abierta, cierra su ventana del servidor y vuelve a abrir este BAT.', flush=True)
        return 1

    url = f'http://{HOST}:{PORT}/?bloque={BLOCK}'
    if options.desarrollo:
        url += '&modo=desarrollo'
    print(TITLE, flush=True)
    print(f'Abre el juego en {url}', flush=True)
    print(f'Verificación de la versión: http://{HOST}:{PORT}/verificar-bloque', flush=True)
    print('Deja abierta esta ventana mientras juegas.', flush=True)
    with server:
        if not options.sin_navegador:
            try:
                opened = webbrowser.open(url)
            except (webbrowser.Error, OSError):
                opened = False
            if not opened:
                print('Abre la dirección indicada arriba en tu navegador.', flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            print('Servidor detenido.', flush=True)
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
