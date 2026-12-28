"""Supervisor simulado en bucle local. Solo históricos ficticios."""
import json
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
    blocked(folder)
    options.write_text(json.dumps(dict(usuario_id=USER,inicializar=True)))
    db,user,private=servidor.ha_storage(folder)
    assert not private
    assert user==USER and servidor.funds(db)['revision']==0
    first=confirm(db,importador.examples())
    with closing(servidor.open_existing(db)) as conn:
        conn.execute('PRAGMA user_version=4')
    options.write_text(json.dumps(dict(usuario_id=USER,inicializar=False)))
    for _ in range(3):
        assert servidor.ha_storage(folder)==(db,USER,False)
        assert servidor.funds(db)==first
    assert db.with_suffix('.v4.sqlite3').is_file()
    other=folder/'restaurada'
    other.mkdir()
    (other/'options.json').write_bytes(options.read_bytes())
    with closing(servidor.open_existing(db)) as conn:
        servidor.backup(conn,other/db.name)
    restored,user,_=servidor.ha_storage(other)
    assert servidor.funds(restored)==first
    restored.rename(other/'retirada')
    (other/'options.json').write_text(json.dumps(dict(usuario_id=USER,inicializar=True)))
    blocked(other)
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
    assert 'ISIN inválido' in page.inner_text('#review') and not page.locator('#confirm').count()
    page.click('#back')
    upload(csv)
    page.click('#confirm')
    page.click('#csv-saved .link')
    assert '470,00' in page.inner_text('.wealth')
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
    request=dict(action='undo',revision=1)
    token=servidor.funds(db,request)['token']
    servidor.funds(db,dict(request,confirm=token,reviewed=True))
    denied(True)
    servidor.state(db,dict(update,data=[],revision=1))
    options=folder/'options.json'
    options.write_text(json.dumps(dict(usuario_id=user,datos_personales=True,inicializar=False)))
    assert servidor.ha_storage(folder)==(db,user,True)
    test=dict(action='import',revision=2,files=importador.examples())
    assert not servidor.funds(db,test,private=True)['canSave']
    ingress(db,user,True)
    denied(False)
    data=servidor.funds(db,private=True)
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
    with tempfile.TemporaryDirectory() as tmp:
        ingress(*history(Path(tmp)))
    with tempfile.TemporaryDirectory() as tmp:
        private_history(Path(tmp))
    print('OK · HA simulado, acceso, prefijos, actualización, reinicios y restauración')
