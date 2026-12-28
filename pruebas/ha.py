"""Supervisor simulado en bucle local. Solo históricos ficticios."""
import json
import struct
import tempfile
import threading
from contextlib import closing
from pathlib import Path
from unittest.mock import patch
from playwright.sync_api import sync_playwright
from entorno import servidor
from libro import confirm
import importador

USER='a'*32
IDENTITY={'X-Remote-User-Id':USER}


def blocked(directory):
    try:
        servidor.ha_storage(directory)
    except ValueError:
        return
    raise AssertionError('Arranque inseguro')


def history(folder):
    options=folder/'options.json'
    options.write_text('{}')
    blocked(folder)
    options.write_text(json.dumps(dict(usuario_id=USER)))
    db,user,private=servidor.ha_storage(folder)
    assert private and user==USER and servidor.funds(db,private=True)['revision']==0
    assert not db.with_suffix('.pruebas.sqlite3').exists()
    db.rename(folder/'retirada')
    blocked(folder)
    # Instalación anterior sin la marca de cartera privada.
    servidor.prepare(db,True)
    first=confirm(db,importador.examples())
    with closing(servidor.open_existing(db)) as conn:
        conn.execute('PRAGMA user_version=4')
    options.write_text(json.dumps(dict(usuario_id=USER,inicializar=False)))
    servidor.prepare(db)
    assert servidor.funds(db)==first
    assert db.with_suffix('.v4.sqlite3').is_file()
    return db,user


def private_import(page,base):
    page.set_extra_http_headers(IDENTITY)
    page.goto(base)
    page.wait_for_selector('text=Sin cierres guardados')
    assert page.inner_text('#version')=='v'+servidor.APP_VERSION
    page.click('#import-now')
    page.wait_for_selector('#choose')
    assert not page.locator('#monthly-example,#long-example,#sample').count()
    csv=servidor.DOT_FILES['/MyInvestor-2024-03.csv'].read_text()
    for old,new in zip(('10','28','36','44','52','60','78'),
            ('ZZTEST000012','ZZTEST000020','METAL','ZZTEST000038','ZZTEST000046','INDICE','USD')):
        csv=csv.replace('XX00000000'+old,new)
    def upload(text):
        page.set_input_files('#monthly-file',dict(name='mes.csv',mimeType='text/csv',buffer=text.encode()))
        page.wait_for_selector('#month-review')
    upload(csv.replace('ZZTEST000012','ZZTEST000013'))
    assert page.locator('.review-errors').is_visible()
    assert 'ISIN inválido' in page.inner_text('#review') and not page.locator('#confirm').count()
    page.click('#back')
    history=csv.replace('2024-03-04','2024-02-04').replace('2024-03-05','2024-02-05')
    history=history.replace(';0;0;0;0;', ';;0;0;0;',2)
    # Abril tiene movimientos pero aún no tiene precios de cierre.
    history=history.rstrip()+'\n'+csv.splitlines()[1].replace('2024-03','2024-04').replace('D05','D09')
    page.set_input_files('#monthly-file',dict(name='historico.csv',mimeType='text/csv',buffer=history.encode()))
    page.wait_for_selector('#confirm')
    assert page.locator('.review-warnings summary').count()==1
    assert '(2)' in page.inner_text('.review-warnings summary')
    assert page.is_disabled('#confirm') and not page.locator('.review-errors').count()
    assert '3 valores liquidativos en 2 meses' in page.inner_text('.review-prices summary')
    assert not page.locator('.review-prices').evaluate('el=>el.open')
    page.click('.review-prices summary')
    assert 'Febrero 2024' in page.inner_text('.review-prices')
    assert 'Vista previa del lote' in page.inner_text('#review')
    assert not page.locator('#advanced').evaluate('el=>el.open')
    if page.locator('#reviewed').count():
        page.check('#reviewed')
    page.click('#confirm')
    page.click('#csv-saved .link')
    assert '470,00' in page.inner_text('.wealth')
    assert page.evaluate('current().month')=='2024-03'
    assert page.inner_text('.summary-donut strong')=='—'
    assert 'TIR en MyInvestor' in page.inner_text('.performance')
    page.reload()
    page.wait_for_selector('.dashboard')
    assert page.evaluate('current().month')=='2024-03'
    page.select_option('.date select','2')
    assert 'Borrador' in page.inner_text('#statusLine')
    page.select_option('.date select','1')
    page.click('#mode')
    page.wait_for_selector('.demo b')
    assert '35.530,45' in page.inner_text('.wealth')
    assert page.inner_text('#version')=='v'+servidor.APP_VERSION
    page.click('#mode')
    page.click('dialog .primary')
    page.wait_for_selector('#import-now')
    assert '470,00' in page.inner_text('.wealth')


def ingress(db,user,private=False):
    with servidor.make_server(db,0,ingress_user=user,private=private) as http, sync_playwright() as pw:
        worker=threading.Thread(target=http.serve_forever,daemon=True)
        worker.start()
        try:
            browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
            page=browser.new_page()
            page.set_default_timeout(6000)
            base=f'http://127.0.0.1:{http.server_port}/'
            api=page.request
            assert api.get(base,headers={**IDENTITY,'X-Forwarded-For':'172.30.32.2'}).status==403
            with patch.object(servidor.Handler,'supervisor','127.0.0.1'):
                if private:
                    private_import(page,base)
                    browser.close()
                    return
                for path in ('','panel.js','api/fondos','Instrucciones-Dot.txt'):
                    assert api.get(base+path).status==403
                    assert api.get(base+path,headers={'X-Remote-User-Id':'b'*32}).status==403
                headers={'X-Demo':'1','Sec-Fetch-Site':'same-origin'}
                payload=dict(key='accounts/24',data=[],revision=0)
                assert api.post(base+'api/demo',headers=headers,data=payload).status==403
                headers.update(IDENTITY)
                assert api.post(base+'api/demo',headers={**headers,'Sec-Fetch-Site':'cross-site'},data=payload).status==403
                assert api.post(base+'api/demo',headers=headers,data=payload).status==200
                for prefix in ('api/hassio_ingress/uno/','otro/dos/'):
                    def proxy(route):
                        url=route.request.url
                        if not url.startswith(base+prefix):
                            return route.abort()
                        response=route.fetch(url=base+url[len(base+prefix):],headers={**IDENTITY,'X-Ingress-Path':'/'+prefix[:-1]})
                        route.fulfill(response=response)
                    page.route('**/*',proxy)
                    page.goto(base+prefix)
                    page.wait_for_selector('.dashboard')
                    assert '1.238,00' in page.inner_text('.wealth')
                    assert page.evaluate("fetch('MyInvestor-2024-03.csv').then(r=>r.headers.get('cache-control'))")=='no-store'
                    page.unroute('**/*',proxy)
            browser.close()
        finally:
            http.shutdown()
            worker.join()


def private_history(folder):
    db,user=history(folder)
    def denied(private):
        try:
            servidor.check_mode(db,private)
        except ValueError:
            return
        raise AssertionError('Cambio de modo inseguro')
    denied(True)
    rows=[dict(id=1,type='Ahorro',name='Cuenta prueba',cents=150000)]
    update=dict(key='liquid/2024-03',data=rows,revision=0)
    servidor.state(db,update)
    original=servidor.funds(db)
    with patch.object(servidor,'backup',side_effect=OSError('Sin espacio')):
        try:
            servidor.ha_storage(folder)
        except OSError:
            pass
        else:
            raise AssertionError('No se detuvo al fallar la copia')
    assert servidor.funds(db)==original and servidor.state(db)[update['key']]['data']==rows
    options=folder/'options.json'
    for _ in range(2):
        assert servidor.ha_storage(folder)==(db,user,True)
        assert not servidor.funds(db,private=True)['periods']
    archive=db.with_suffix('.pruebas.sqlite3')
    assert list(folder.glob('*.pruebas*.sqlite3'))==[archive]
    assert servidor.funds(archive)==original and servidor.state(archive)[update['key']]['data']==rows
    test=dict(action='import',revision=0,files=importador.examples())
    assert not servidor.funds(db,test,private=True)['canSave']
    ingress(db,user,True)
    denied(False)
    data=servidor.funds(db,private=True)
    assert len(data['periods'])==3
    assert len(data['history'])==1 and len(data['extra'])==5
    assert not servidor.state(db,private=True)
    servidor.state(db,dict(update,key='personal/2024-03'),private=True)
    servidor.state(db,dict(key='class/ZZTEST000012',data='variable',revision=0),private=True)
    target=folder/'recuperada'
    target.mkdir()
    (target/'options.json').write_bytes(options.read_bytes())
    with closing(servidor.open_existing(db)) as conn:
        servidor.backup(conn,target/db.name)
    for _ in range(2):
        restored,owner,private=servidor.ha_storage(target)
        assert private and owner==user
        servidor.check_mode(restored,private)
        assert servidor.funds(restored,private=True)==data
        assert servidor.state(restored,private=True)==servidor.state(db,private=True)


if __name__=='__main__':
    for name,size in [('icon.png',(128,128)),('logo.png',(250,100))]:
        png=(servidor.ROOT/name).read_bytes()
        assert png.startswith(b'\x89PNG\r\n\x1a\n')
        assert struct.unpack('>II',png[16:24])==size
    with tempfile.TemporaryDirectory() as tmp:
        ingress(*history(Path(tmp)))
    with tempfile.TemporaryDirectory() as tmp:
        private_history(Path(tmp))
    print('OK · HA simulado, acceso, prefijos, actualización, reinicios y restauración')
