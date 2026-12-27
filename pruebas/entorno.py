"""Instancia efímera independiente de la vista del usuario."""
import contextlib
import sys
import tempfile
import threading
from pathlib import Path

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import servidor


@contextlib.contextmanager
def instancia():
    with tempfile.TemporaryDirectory() as carpeta:
        db=Path(carpeta)/'demo.sqlite3'
        servidor.prepare(db,create=True)
        with servidor.make_server(db,port=0) as server:
            hilo=threading.Thread(target=server.serve_forever,daemon=True)
            hilo.start()
            try:
                yield f'http://127.0.0.1:{server.server_port}/'
            finally:
                server.shutdown()
                hilo.join()
