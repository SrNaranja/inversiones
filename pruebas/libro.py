"""Prueba las vistas con datos del motor, actualización 0.8 simulada y recuperación."""
import contextlib
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
from entorno import servidor, instancia
from importar_web import serve
import importador


def confirm(db, files):
    data=dict(revision=servidor.funds(db)['revision'],action='import',files=files)
    plan=servidor.funds(db,data)
    assert plan['canSave'],plan['errors']
    return servidor.funds(db,dict(data,confirm=plan['token'],reviewed=True))


def migration(folder):
    db=Path(folder)/'demo.sqlite3'
    servidor.prepare(db,True)
    first=confirm(db,importador.examples())
    assert [f['gain'] for f in first['panel'][1]['funds']]==['116.00','12.00']
    assert [f['profit'] for f in first['panel'][1]['funds']]==['36.00','12.00']
    assert first['panel'][1]['capital']=='1110.00'
    assert first['panel'][1]['purchases']=='110.00'
    assert servidor.state(db,dict(key='accounts/24',data=[dict(id=1,type='Ahorro',name='Anterior',cents=40000)],revision=0))
    with contextlib.closing(servidor.open_existing(db)) as conn:
        conn.execute('PRAGMA user_version=4')
    for _ in range(2):
        servidor.prepare(db)
        assert servidor.funds(db)==first
        assert 'accounts/24' in servidor.state(db)
    assert db.with_suffix('.v4.sqlite3').exists()
    return db


def restore(p,folder):
    db=migration(folder)
    with serve(db) as url:
        p.goto(url.split('#')[0])
        p.wait_for_selector('.dashboard')
        assert '1.238,00' in p.inner_text('.wealth')
        assert '48,00' in p.inner_text('.performance')
        assert 'Saldo pendiente' in p.inner_text('#statusLine')
        p.locator('.wealth button').last.click()
        p.get_by_text('+ Añadir cuenta').click()
        p.fill('[name=alias]','Diaria')
        p.fill('[name=amount]','250,50')
        p.click('#account-form .primary')
        p.wait_for_selector('text=Saldo guardado para')
        p.evaluate('go(0)')
        assert '1.488,50' in p.inner_text('.wealth')
        p.select_option('.date select','0')
        assert '1.080,00' in p.inner_text('.wealth') and '250,50' not in p.inner_text('.wealth')
        p.evaluate('go(8)')
        p.click('#zero-cash')
        p.wait_for_selector('text=Saldo declarado')
        p.select_option('.date select','1')
        p.evaluate('go(6)')
        p.locator('tbody select').first.select_option('fija')
        p.wait_for_function("store['class/XX0000000010']?.data==='fija'")
        p.evaluate('go(12)')
        p.wait_for_selector('#csv-report')
        p.locator('[data-quote]').last.click()
        p.fill('#csv-quote [name=price]','58')
        p.click('#csv-quote button')
        p.check('#reviewed')
        p.click('#confirm')
        p.click('#csv-saved .link')
        assert '1.494,50' in p.inner_text('.wealth') and '54,00' in p.inner_text('.performance')
        p.evaluate('go(3)')
        report=p.inner_text('pre')
        assert '1.244,00' in report and '134,00' in report and '1.494,50' in report
        copy=Path(folder)/'restaurada'/'demo.sqlite3'
        copy.parent.mkdir()
        with contextlib.closing(servidor.open_existing(db)) as conn:
            servidor.backup(conn,copy)
    with serve(copy) as url:
        p.goto(url.split('#')[0]+'#informes')
        assert p.inner_text('pre')==report
        p.evaluate('go(6)')
        assert p.locator('tbody select').first.input_value()=='fija'
        p.evaluate('go(12)')
        p.click('#undo')
        p.check('#reviewed')
        p.click('#confirm')
        p.click('#csv-saved .link')
        assert '1.488,50' in p.inner_text('.wealth')


def long_example(p,url):
    p.goto(url+'#importar')
    p.click('#long-example')
    p.wait_for_selector('#confirm')
    assert '108 compras' in p.inner_text('#review')
    assert p.request.get(url+'api/fondos').json()['revision']==0
    p.click('#confirm')
    p.click('#csv-saved .link')
    assert p.locator('.date option').count()==36
    assert '26.280,45' in p.inner_text('.wealth') and '35.530,45' in p.inner_text('.wealth')
    assert p.locator('.quick-link').nth(6).locator('b').inner_text()!='—'
    for width in [390,768,1440]:
        p.set_viewport_size(dict(width=width,height=850))
        for i in [*range(12),0]:
            p.evaluate('i=>go(i)',i)
            assert p.evaluate('document.documentElement.scrollWidth <= innerWidth'),(width,i)
            text=p.inner_text('#content')
            assert not any(bad in text for bad in ['NaN','undefined','Infinity','Horizonte Global','MyInvestor Metal']),i
            if i==5:
                assert p.locator('.return-plot svg').count()
            if i==2:
                assert p.locator('tbody tr').count()==108
            if i==11:
                assert p.locator('tbody tr').count()==3
    p.evaluate('go(1)')
    p.locator('tbody button').first.click()
    p.click('.compare-now')
    p.select_option('[data-control=benchmark]','2')
    assert p.locator('.series-key button').count()==3
    p.evaluate('go(3)')
    with p.expect_download() as downloaded:
        p.get_by_text('Descargar CSV').click()
    assert len(downloaded.value.path().read_text().splitlines())==4
    p.reload()
    p.wait_for_selector('pre')
    assert '35.530,45' in p.inner_text('pre')


def incomplete(p,url):
    p.goto(url+'#importar')
    p.click('#monthly-example')
    p.click('#confirm')
    p.click('#csv-saved .link')
    assert 'Borrador' in p.inner_text('#statusLine')
    assert 'Completar precios' in p.inner_text('.alerts')
    assert '—' in p.inner_text('.wealth')
    for i in range(12):
        p.evaluate('i=>go(i)',i)
        assert 'NaN' not in p.inner_text('#content')
    p.goto(url+'?ejemplo=3#resumen')
    p.wait_for_selector('.dashboard')
    assert '35.530,45' in p.inner_text('.wealth')
    p.evaluate('go(8)')
    p.locator('.account-item button').first.click()
    p.fill('[name=amount]','123,45')
    p.click('#account-form .primary')
    p.wait_for_selector('text=Saldo guardado para')
    p.evaluate('go(12)')
    p.click('a[href="./#importar"]')
    p.wait_for_selector('#undo')
    assert p.request.get(url+'api/fondos').json()['counts']['mov']==4
    assert not p.request.get(url+'api/demo').json()
    p.click('#undo')
    p.check('#reviewed')
    p.click('#confirm')
    p.wait_for_selector('text=Lote 2 guardado')
    p.evaluate('go(0)')
    assert p.locator('.date option').count()==13


if __name__=='__main__':
    with sync_playwright() as pw, tempfile.TemporaryDirectory() as folder:
        browser=pw.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
        p=browser.new_page()
        p.set_default_timeout(12000)
        errors=[]
        p.on('pageerror',lambda e: errors.append(str(e)))
        restore(p,folder)
        print('Migración y restauración correctas',flush=True)
        with instancia() as url:
            long_example(p,url)
        with instancia() as url:
            incomplete(p,url)
        assert not errors,errors
        browser.close()
        print('Panel conectado OK')
