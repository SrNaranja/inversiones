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
    db,user=servidor.ha_storage(folder)
    assert user==USER and servidor.funds(db)['revision']==0
    first=confirm(db,importador.examples())
    with closing(servidor.open_existing(db)) as conn:
        conn.execute('PRAGMA user_version=4')
    options.write_text(json.dumps(dict(usuario_id=USER,inicializar=False)))
    for _ in range(3):
        assert servidor.ha_storage(folder)==(db,USER)
        assert servidor.funds(db)==first
    assert db.with_suffix('.v4.sqlite3').is_file()
    other=folder/'restaurada'
    other.mkdir()
    (other/'options.json').write_bytes(options.read_bytes())
    with closing(servidor.open_existing(db)) as conn:
        servidor.backup(conn,other/db.name)
    restored,user=servidor.ha_storage(other)
    assert servidor.funds(restored)==first
    restored.rename(other/'retirada')
    (other/'options.json').write_text(json.dumps(dict(usuario_id=USER,inicializar=True)))
    blocked(other)
    return db,user


def ingress(db,user):
    with servidor.make_server(db,0,ingress_user=user) as http, sync_playwright() as pw:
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


if __name__=='__main__':
    with tempfile.TemporaryDirectory() as tmp:
        ingress(*history(Path(tmp)))
    print('OK · HA simulado, acceso, prefijos, actualización, reinicios y restauración')
