"""Ensayo aislado con dos CSV ficticios. No lee rutas de producción ni usa la red."""
import csv
import sqlite3
import tempfile
import unittest
from contextlib import closing
from decimal import Decimal as D
from pathlib import Path

EJEMPLOS = Path(__file__).resolve().parents[1] / "ejemplos"


def rows(name):
    with (EJEMPLOS / name).open(encoding="utf-8-sig", newline="") as src:
        return list(csv.DictReader(src, delimiter=";"))


def existing(path):
    # No crear una cartera en blanco al abrir una ruta equivocada.
    return sqlite3.connect(path.resolve().as_uri() + "?mode=rw", uri=True)


def check(db):
    if db.execute("PRAGMA integrity_check").fetchall() != [("ok",)]:
        raise ValueError("Base de datos incoherente")
    if db.execute("PRAGMA foreign_key_check").fetchall():
        raise ValueError("Relaciones incorrectas")


def snapshot(db, target):
    if target.exists():
        raise FileExistsError(target)
    with closing(sqlite3.connect(target)) as dst:
        db.backup(dst)
        check(dst)


def import_demo(db):
    movements = rows("movimientos.csv")
    prices = rows("precios.csv")
    with db:
        for record in movements:
            values = tuple(record[k] for k in ("referencia", "fecha_operacion", "tipo",
                                              "isin", "participaciones", "neto", "traspaso_id"))
            prior = db.execute("SELECT * FROM operaciones WHERE ref=?", values[:1]).fetchone()
            if prior and prior != values:
                raise ValueError("Referencia con cambios")
            if not prior:
                db.execute("INSERT INTO operaciones VALUES (?,?,?,?,?,?,?)", values)
        for record in prices:
            key = record["fecha_vl"], record["isin"]
            prior = db.execute("SELECT vl FROM precios WHERE dia=? AND isin=?", key).fetchone()
            if prior and prior[0] != record["precio"]:
                raise ValueError("Precio con cambios")
            if not prior:
                db.execute("INSERT INTO precios VALUES (?,?,?)", (*key, record["precio"]))


def summary(db, date):
    holdings, paid = {}, D(0)
    for symbol, op, units, cash in db.execute(
            "SELECT isin,tipo,unidades,neto FROM operaciones WHERE dia<=? ORDER BY dia,ref", (date,)):
        sign = {"COMPRA": 1, "TRASPASO_ENTRADA": 1, "TRASPASO_SALIDA": -1}[op]
        holdings[symbol] = holdings.get(symbol, D(0)) + sign * D(units)
        if op == "COMPRA":
            paid += D(cash)
    prices = dict(db.execute("SELECT isin,vl FROM precios WHERE dia=?", (date,)))
    total = sum(q * D(prices[k]) for k, q in holdings.items() if q)
    return total, total - paid, sorted(holdings.values())


def records(db):
    return [db.execute("SELECT * FROM " + name + " ORDER BY 1,2").fetchall()
            for name in ("operaciones", "precios", "ajustes", "cierres")]


def upgrade(db, fail=False):
    version = db.execute("PRAGMA user_version").fetchone()[0]
    if version == 2:
        return
    if version != 1:
        raise ValueError("Esquema incompatible")
    with db:
        db.execute("BEGIN IMMEDIATE")
        db.execute("CREATE TABLE versiones (numero INTEGER PRIMARY KEY, motivo TEXT)")
        db.execute("INSERT INTO versiones VALUES (2,'Ensayo')")
        db.execute("PRAGMA user_version=2")
        if fail:
            db.execute("DELETE FROM operaciones")
            raise RuntimeError("Interrupción simulada")
        check(db)


class Ensayo(unittest.TestCase):
    def test_actualizacion_y_traslado(self):
        with tempfile.TemporaryDirectory() as work:
            root = Path(work)
            src, dst = (root / n / "inversiones.sqlite3" for n in ("origen", "destino"))
            src.parent.mkdir()
            dst.parent.mkdir()
            backup = root / "anterior.sqlite3"
            with closing(sqlite3.connect(src)) as db:
                db.executescript("""
                    PRAGMA journal_mode=WAL;
                    PRAGMA user_version=1;
                    CREATE TABLE operaciones(ref TEXT PRIMARY KEY,dia TEXT,tipo TEXT,isin TEXT,
                                             unidades TEXT,neto TEXT,traspaso TEXT);
                    CREATE TABLE precios(dia TEXT, isin TEXT, vl TEXT, PRIMARY KEY(dia,isin));
                    CREATE TABLE ajustes(clave TEXT PRIMARY KEY, valor TEXT);
                    CREATE TABLE cierres(dia TEXT, version INTEGER, valor TEXT, PRIMARY KEY(dia,version));
                    INSERT INTO ajustes VALUES('vista','mensual');
                """)
                import_demo(db)
                import_demo(db)
                self.assertEqual(db.execute("SELECT COUNT(*) FROM operaciones").fetchone()[0], 4)
                self.assertEqual(summary(db,"2024-01-31"), (1080,80,[10]))
                self.assertEqual(summary(db,"2024-02-29"), (1238,128,[6,8]))
                with db:
                    for date in ("2024-01-31","2024-02-29"):
                        db.execute("INSERT INTO cierres VALUES (?,1,?)", (date, str(summary(db,date)[0])))
                baseline = records(db)
                snapshot(db, backup)
                with self.assertRaises(RuntimeError):
                    upgrade(db, fail=True)
                self.assertEqual(db.execute("PRAGMA user_version").fetchone()[0], 1)
                self.assertEqual(records(db), baseline)
                upgrade(db)
                self.assertEqual(records(db), baseline)
                snapshot(db, dst)
            for _ in range(2):
                with closing(existing(dst)) as db:
                    check(db)
                    self.assertEqual(db.execute("PRAGMA user_version").fetchone()[0], 2)
                    upgrade(db)
                    self.assertEqual(records(db), baseline)
                    self.assertEqual(summary(db,"2024-02-29"), (1238,128,[6,8]))
            with closing(existing(backup)) as saved:
                snapshot(saved, root / "restaurada.sqlite3")
            with closing(existing(root / "restaurada.sqlite3")) as restored:
                self.assertEqual(restored.execute("PRAGMA user_version").fetchone()[0], 1)
                self.assertEqual(records(restored), baseline)
            with self.assertRaises(sqlite3.OperationalError):
                existing(root / "ausente.sqlite3")


if __name__ == "__main__":
    unittest.main(verbosity=2)
