"""Migración de esquema de prueba, reapertura, recuperación y conflictos."""
import contextlib
import sqlite3
import tempfile
import unittest
from pathlib import Path
from entorno import servidor


class Datos(unittest.TestCase):
    def test_historial(self):
        with tempfile.TemporaryDirectory() as root:
            db=Path(root)/'demo.sqlite3'
            with contextlib.closing(sqlite3.connect(db)) as conn:
                conn.executescript('''CREATE TABLE settings(key TEXT PRIMARY KEY, body TEXT, revision INTEGER);
                  INSERT INTO settings VALUES('accounts/24','[{"id":42,"name":"Demo","type":"Ahorro","cents":333}]',1);
                  PRAGMA user_version=1;''')
            servidor.prepare(db)
            before=servidor.state(db)
            self.assertEqual(before['accounts/24']['data'][0]['cents'],333)
            for _ in range(2):
                servidor.prepare(db)
                self.assertEqual(servidor.state(db),before)
            update={'key':'accounts/24','data':[],'revision':1}
            self.assertEqual(servidor.state(db,update),{'revision':2})
            self.assertIsNone(servidor.state(db,update))
            restored=Path(root)/'traslado'/'demo.sqlite3'
            restored.parent.mkdir()
            with contextlib.closing(servidor.open_existing(db)) as conn:
                servidor.backup(conn,restored)
                self.assertEqual(conn.execute('SELECT count(*) FROM revisions').fetchone()[0],2)
            servidor.prepare(restored)
            self.assertEqual(servidor.state(db),servidor.state(restored))
            original=db.with_suffix('.v1.sqlite3')
            servidor.prepare(original)
            self.assertEqual(servidor.state(original),before)
            with self.assertRaises(sqlite3.Error):
                servidor.prepare(Path(root)/'ausente.sqlite3')

    def test_error_migracion(self):
        with tempfile.TemporaryDirectory() as root:
            db=Path(root)/'demo.sqlite3'
            with contextlib.closing(sqlite3.connect(db)) as conn:
                conn.executescript('CREATE TABLE settings(key TEXT); PRAGMA user_version=1;')
                with self.assertRaises(sqlite3.Error):
                    servidor.prepare(db)
                self.assertEqual(conn.execute('PRAGMA user_version').fetchone()[0],1)
                self.assertFalse(conn.execute("SELECT name FROM sqlite_master WHERE name='revisions'").fetchall())


if __name__ == '__main__':
    unittest.main()
