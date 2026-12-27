"""Recorrido del importador en Chromium y recuperación en otro servidor."""
import contextlib
import tempfile
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright
from entorno import servidor


@contextlib.contextmanager
def serve(db):
    servidor.prepare(db)
    with servidor.make_server(db,port=0) as server:
        thread=threading.Thread(target=server.serve_forever,daemon=True)
        thread.start()
        try:
            yield f'http://127.0.0.1:{server.server_port}/#importar'
        finally:
            server.shutdown()
            thread.join()


def report(p):
    p.wait_for_selector('#csv-report')
    with p.expect_download() as downloaded:
        p.click('#csv-report')
    return p.locator('#csv-detail').inner_text(),downloaded.value.path().read_text()


def run(p,tmp):
    db=Path(tmp)/'demo.sqlite3'
    servidor.prepare(db,True)
    errors=[]
    p.on('pageerror',lambda e: errors.append(str(e)))
    with serve(db) as url:
        p.goto(url)
        p.click('#advanced>summary')
        p.click('#sample')
        p.click('#preview')
        p.wait_for_selector('#confirm')
        for width in [390,768,1440]:
            p.set_viewport_size(dict(width=width,height=920))
            assert p.evaluate('document.documentElement.scrollWidth <= innerWidth'),width
        p.click('#confirm')
        p.wait_for_selector('#csv-report')
        assert '48,00' in p.inner_text('#csv-detail')
        p.reload()
        p.click('#advanced>summary')
        p.click('#sample')
        p.click('#preview')
        p.wait_for_selector('#review details')
        assert not p.locator('#confirm').count()
        p.click('#clear')
        p.locator('[data-quote]').last.click()
        p.fill('#csv-quote [name=price]','58')
        p.click('#csv-quote button')
        p.wait_for_selector('#reviewed')
        assert p.is_disabled('#confirm')
        p.check('#reviewed')
        p.click('#confirm')
        p.wait_for_selector('#csv-version option[value="1"]',state='attached')
        assert '54,00' in p.inner_text('#csv-detail')
        p.select_option('#csv-version','1')
        assert '48,00' in p.inner_text('#csv-detail')
        p.select_option('#csv-version','0')
        expected=report(p)
        with contextlib.closing(servidor.open_existing(db)) as conn:
            copy=Path(tmp)/'copia'/'demo.sqlite3'
            copy.parent.mkdir()
            servidor.backup(conn,copy)
    with serve(copy) as url:
        p.goto(url)
        assert expected==report(p)
        p.click('#undo')
        p.check('#reviewed')
        p.click('#confirm')
        p.wait_for_selector('text=Lote 3 guardado')
        assert '48,00' in p.inner_text('#csv-detail')
        p.click('#advanced>summary')
        p.click('#sample')
        p.fill('#csv-mov',p.input_value('#csv-mov').replace('XX','ZZ'))
        p.click('#preview')
        assert 'ficticios' in p.inner_text('#csv-alert')
        p.click('#clear')
        p.set_input_files('#file-vl',servidor.ROOT/'ejemplos'/'precios.csv')
        p.wait_for_function("document.querySelector('#csv-vl').value.length>0")
        p.click('#preview')
        p.wait_for_selector('#review details')
        assert not p.locator('#confirm').count()
        assert not errors,errors


if __name__=='__main__':
    with sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
        browser=pw.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
        page=browser.new_page()
        page.set_default_timeout(12000)
        run(page,tmp)
        browser.close()
        print('Importación y restauración en Chromium OK')
