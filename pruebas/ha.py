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
    history=history.replace(';116;EUR;116;0;0;0;0;116;INT-MARZO',';115;EUR;115;0;0;0;0;115;INT-MARZO')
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
    assert page.evaluate('current().live')
    assert page.inner_text('.date option:first-child')=='Actual'
    assert '821,00' in page.inner_text('.wealth'),page.inner_text('.wealth')
    assert page.inner_text('.summary-donut strong').endswith('%')
    assert page.evaluate("inferredClass('MSCI ACWI USD (Acc)')")=='variable'
    assert 'TIR personal' in page.inner_text('.performance')
    page.reload()
    page.wait_for_selector('.dashboard')
    assert page.evaluate('current().live')
    page.locator('nav').get_by_text('Datos e informes').click()
    assert 'Cobertura histórica' in page.inner_text('#content')
    assert 'Sin valoración' in page.inner_text('#content')
    assert 'Solo cierres' in page.inner_text('#content')
    page.set_viewport_size(dict(width=390,height=844))
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.set_viewport_size(dict(width=1280,height=850))
    bank=page.locator('details').filter(has_text='Saldos bancarios por revisar')
    assert not bank.evaluate('el=>el.open')
    assert 'Mes en curso' in page.inner_text('#content')
    assert 'Meses con valoración' in page.inner_text('#content')
    bank.locator('summary').click()
    assert 'Sin saldo registrado' in bank.inner_text()
    page.locator('.wealth-tabs').get_by_text('Informes',exact=True).click()
    assert page.locator('pre').count()==1
    page.locator('.wealth-tabs').get_by_text('Importar').click()
    page.wait_for_selector('#choose')
    page.locator('.wealth-tabs').get_by_text('Estado de los datos').click()
    page.get_by_text('Febrero 2024 →',exact=True).click()
    assert page.evaluate('current().month')=='2024-02'
    page.select_option('.date select',index=0)
    assert page.evaluate('current().live')
    def mock_price(code):
        return dict(isin=code,fecha_vl='2024-04-30',precio='120' if code.endswith('12') else '60',
                    divisa='EUR',tipo='VL',fuente='Finect')
    with patch.object(servidor,'finect_quote',side_effect=mock_price):
        page.click('.valuation button')
        page.click('#apply-valuation')
        page.wait_for_selector('text=2 de 2 respuestas')
        page.click('#dismiss')
    assert '840,00' in page.inner_text('.wealth')
    with patch.object(servidor,'finect_quote',side_effect=TimeoutError), patch.object(servidor,'market_page',side_effect=TimeoutError):
        page.click('.valuation button')
        page.click('#apply-valuation')
        page.wait_for_selector('text=0 de 2 respuestas')
        notice=page.locator('dialog[open] [role=status]')
        assert 'Tiempo de espera agotado' in notice.inner_text()
        assert notice.evaluate('el=>getComputedStyle(el).color')=='rgb(174, 50, 67)'
        page.click('#dismiss')
    assert '840,00' in page.inner_text('.wealth')
    page.select_option('.date select','0')
    page.click('.valuation button')
    with patch.object(servidor,'finect_quote',side_effect=mock_price):
        page.click('#fetch-month')
        page.wait_for_selector('text=Sin precios válidos')
    page.click('#dismiss')
    page.select_option('.date select','2')
    assert 'Borrador' in page.inner_text('#statusLine')
    with patch.object(servidor,'finect_quote',side_effect=OSError), patch.object(servidor,'market_page',side_effect=OSError):
        page.click('.valuation button')
        page.click('#fetch-month')
        page.wait_for_selector('#review #confirm')
        assert page.evaluate("document.querySelector('#csv-vl').value.includes('2024-04-30')")
        page.click('#cancel')
    page.evaluate('go(0)')
    page.select_option('.date select','1')
    assert '470,00' in page.inner_text('.wealth')
    page.click('.valuation button')
    assert not page.locator('#verify-month').count()
    page.click('#balance-link')
    page.click('#zero-cash')
    page.wait_for_function('hasCash(end)')
    page.evaluate('go(0)')
    page.click('.valuation button')
    assert page.is_disabled('#apply-valuation')
    page.check('#verify-month')
    page.click('#apply-valuation')
    page.wait_for_function('current().sealed')
    page.reload()
    page.wait_for_selector('.dashboard')
    assert page.evaluate('current().live') and '840,00' in page.inner_text('.wealth')
    page.select_option('.date select','1')
    assert page.evaluate("periodState(current())")=='Cerrado con avisos'
    page.evaluate('go(2)')
    page.once('dialog',lambda dialog:dialog.accept())
    page.get_by_text('Aceptar diferencia y conciliar',exact=True).click()
    page.wait_for_function("periodState(current())==='Cerrado'")
    page.locator('summary').filter(has_text='Traspasos conciliados').click()
    page.once('dialog',lambda dialog:dialog.accept())
    page.get_by_text('Reabrir conciliación',exact=True).click()
    page.wait_for_function("periodState(current())==='Cerrado con avisos'")
    page.once('dialog',lambda dialog:dialog.accept())
    page.get_by_text('Aceptar diferencia y conciliar',exact=True).click()
    page.wait_for_function("periodState(current())==='Cerrado'")
    page.click('#mode')
    page.wait_for_selector('.demo b')
    assert '35.530,45' in page.inner_text('.wealth')
    assert page.inner_text('#version')=='v'+servidor.APP_VERSION
    page.click('#mode')
    page.click('dialog .primary')
    page.wait_for_selector('#import-now')
    assert '840,00' in page.inner_text('.wealth')


    # Añadir activos sin alterar el cierre de marzo ya confirmado.
    from fondos import EXTENDED
    def line(*cells):
        return ';'.join([*cells,*['']*(24-len(cells))])
    d='2024-04-08'
    last='2024-04-30'
    page.click('#import-now')
    page.wait_for_selector('#choose')
    upload('\n'.join([EXTENDED,
        line(d,d,'Demo','M1','COMPRA','METAL','Gestionada','','','EUR','','','','','','100','','METAL'),
        line(last,'','Demo','Informe','METAL','METAL','Gestionada','','110','EUR'),
        line(d,d,'Demo','E1','COMPRA','ZZTEST000038','Cotizado','2','25','EUR','50','0','0','0','0','50','','ETF','DEMO','XETRA'),
        line(last,'','Demo','Informe','ETF','ZZTEST000038','Cotizado','','30','EUR'),
        line(last,'','Demo','Informe','VL','ZZTEST000012','Azul','','120','EUR'),
        line(last,'','Demo','Informe','VL','ZZTEST000020','Verde','','60','EUR'),
        line(last,'','Corriente','Informe','SALDO','CAJA','Cuenta','','200','EUR')]))
    if page.locator('#reviewed').count():
        page.check('#reviewed')
    page.click('#confirm')
    page.wait_for_selector('#csv-saved')
    page.evaluate("selectPeriod('2024-04');go(1)")
    assert page.evaluate('cash(end)')==200
    assert page.evaluate('latestBalance(ledger.periods.length-1).rows[0].cents')==20000
    page.click('#import-now')
    upload(EXTENDED+'\n'+line('2024-03-31','','Corriente','Informe','SALDO','CAJA','Cuenta','','95','EUR'))
    assert page.input_value('select[data-balance]')=='manual'
    page.select_option('select[data-balance]','csv')
    page.click('#back')
    page.evaluate("selectPeriod('2024-04');go(1)")
    groups=page.locator('.asset-block summary')
    assert groups.count()==3
    assert '110,00' in groups.nth(1).inner_text() and '10,00 %' in groups.nth(1).inner_text()
    assert '60,00' in groups.nth(2).inner_text() and '20,00 %' in groups.nth(2).inner_text()
    page.select_option('#group-filter','listed')
    assert groups.count()==1 and page.locator('.plot svg').count()==2
    assert page.evaluate('investmentSeries(windowFor()).at(-1).market')==60
    assert abs(page.evaluate('investmentSeries(windowFor()).at(-1).growth')-20)<0.001
    page.select_option('#group-filter','')
    groups.first.click()
    assert page.locator('.asset-block[open]').count()==2
    page.get_by_label('Seleccionar Gestionada').check()
    page.get_by_label('Seleccionar Cotizado').check()
    assert '170,00' in page.inner_text('.kpi-cards')
    assert abs(page.evaluate('investmentSeries(windowFor()).at(-1).growth')-13.33)<0.001
    page.get_by_role('button',name='Gestionada',exact=True).click()
    assert 'Cartera agregada' in page.inner_text('dialog[open]')
    page.keyboard.press('Escape')
    page.evaluate('go(6)')
    switches=page.locator('.asset-switch button')
    assert page.locator('.asset-switch [aria-pressed=true]').count()==4
    switches.nth(0).click()
    assert page.locator('tbody tr').count()==2
    assert page.evaluate('distributionFor(end,allocationGroups).total')==370
    assert 'Ahorros líquidos' in page.inner_text('.summary-mix')
    switches.nth(3).click()
    assert 'Ahorros líquidos' not in page.inner_text('.summary-mix')
    assert '170,00' in page.inner_text('.quick-charts')
    switches.nth(1).click()
    assert page.locator('tbody tr').count()==1
    assert '60,00' in page.inner_text('.quick-charts')
    page.get_by_label('Clase de Cotizado').select_option('oro')
    page.wait_for_function("store['class/ZZTEST000038']?.data==='oro'")
    assert 'Oro' in page.inner_text('.summary-mix') and '100,00 %' in page.inner_text('.summary-mix')
    page.get_by_label('Clase de Cotizado').select_option('cripto')
    page.wait_for_function("store['class/ZZTEST000038']?.data==='cripto'")
    assert 'Criptoactivos' in page.inner_text('.summary-mix')
    assert page.evaluate('distributionFor(end).total')>170
    switches.nth(3).click()
    switches.nth(2).click()
    assert page.evaluate('distributionFor(end,allocationGroups).total')==200
    assert '100,00 %' in page.inner_text('.summary-mix')
    switches.nth(2).click()
    switches.nth(0).click()
    switches.nth(1).click()
    assert page.locator('.asset-switch [aria-pressed=true]').count()==4
    # Simulación aislada sin modificar el histórico guardado.
    assert page.evaluate("""() => {
      const p=current(), saved={...p}
      try {
        p.funds=[{asset:'METAL',name:'Gestionada',value:400},{asset:'ETF',name:'Gold',value:200},
          {asset:'ETF',name:'Bitcoin',value:100},{asset:'FONDO',name:'Bonds',value:100}]
        p.closing=800
        p.transit=0
        const a=bookRisk(end,true), b=bookRisk(end,false)
        return [a.loss,a.score,b.loss,b.score,scoreCard(true).includes(money(815)),
          scoreCard(false).includes(money(615)),bookRiskPage().includes('¿Cómo se calcula el riesgo?')]
      } finally {Object.assign(p,saved)}
    }""")==[185,4,185,5,True,True,True]


    page.get_by_text('Editar categorías',exact=True).click()
    page.fill('dialog input[name=addition]','Temática')
    page.click('dialog button.primary')
    page.wait_for_selector('dialog',state='hidden')
    page.locator('tr').filter(has_text='Cotizado').get_by_text('Repartir %').click()
    page.fill('dialog [name=cripto]','0')
    page.fill('dialog [name=fija]','40')
    page.fill('dialog [name=variable]','50')
    page.click('dialog button.primary')
    assert '100 %' in page.inner_text('dialog [role=alert]')
    page.fill('dialog [name=variable]','60')
    page.click('dialog button.primary')
    page.wait_for_selector('dialog',state='hidden')
    page.evaluate('go(1)')
    page.get_by_text('Editar grupos',exact=True).click()
    page.fill('dialog input[name=addition]','Selección')
    page.locator('dialog label').filter(has_text='Cotizado').locator('select').select_option('new')
    page.click('dialog button.primary')
    page.wait_for_selector('dialog',state='hidden')
    assert 'Selección · 1' in page.inner_text('#content')
    page.evaluate('go(6)')
    assert page.evaluate("""() => distributionFor(end,new Set([Object.keys(assetGroups).at(-1)])).parts.map(p=>p.amount)""")==[24,36]
    page.click('#import-now')
    balances='fecha;cuenta;saldo_eur;estado\n2024-02-29;Prueba;123.45;Cierre\n2024-04-15;Prueba;88;Provisional'
    page.set_input_files('#monthly-file',dict(name='saldos.csv',mimeType='text/csv',buffer=balances.encode()))
    page.wait_for_selector('#reviewed')
    assert 'omitidos' in page.inner_text('#review')
    page.check('#reviewed')
    page.click('#confirm')
    page.wait_for_selector('#csv-saved')
    page.evaluate("selectPeriod('2024-02');go(8)")
    assert page.evaluate('cash(end)')==123.45
    page.evaluate('go(3,-1,true)')
    page.set_viewport_size(dict(width=390,height=844))
    page.click('#history-close')
    page.wait_for_selector('dialog[open]')
    assert 'Bloqueado' in page.inner_text('dialog') and 'Abril 2024' in page.inner_text('dialog')
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth && document.querySelector("dialog").scrollWidth<=document.querySelector("dialog").clientWidth')
    assert page.is_disabled('#seal-history')
    page.check('#verify-history')
    page.click('#seal-history')
    page.wait_for_selector('text=Cierre completado')
    page.reload()
    page.wait_for_function("ledger?.periods.some(p=>p.month==='2024-04'&&p.sealed)")
    assert page.evaluate("!ledger.periods[0].sealed&&!ledger.periods.at(-1).sealed")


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
    assert len(data['history'])==3 and len(data['extra'])==9
    assert data['sealed']['2024-03']
    assert set(servidor.state(db,private=True))=={'personal/2024-03','class/ZZTEST000038','layout'}
    with patch.object(servidor,'finect_quote',side_effect=OSError), patch.object(servidor,'market_page',side_effect=OSError):
        retry=servidor.funds(db,dict(action='quotes',revision=data['revision']),private=True)
        assert retry['live']==data['live'] and retry['periods']==data['periods']
    def fake_market(url):
        assert '/DEMO.DE?' in url
        return market_json()
    with patch.object(servidor,'finect_quote',side_effect=OSError), patch.object(servidor,'market_page',side_effect=lambda url: fake_market(url) if 'yahoo' in url else ''):
        updated=servidor.funds(db,dict(action='quotes',revision=data['revision']),private=True)
    assert updated['refreshed']['total']==3 and updated['refreshed']['received']==1
    assert updated['periods']==data['periods']
    etf=next(f for f in updated['live']['funds'] if f['asset']=='ETF')
    assert etf['source']=='Yahoo Finance Xetra' and float(etf['value'])==64
    servidor.state(db,dict(update,key='personal/2024-03',revision=1),private=True)
    data=servidor.funds(db,private=True)
    assert not data['sealed']['2024-03']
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


def market_json(**override):
    meta=dict(symbol='DEMO.DE',currency='EUR',exchangeName='GER',regularMarketTime=1730293200,regularMarketPrice=32)
    meta.update(override)
    return json.dumps(dict(chart=dict(result=[dict(meta=meta)])))

def listed_quotes():
    f=dict(asset='ETP',exchange='XETR',ticker='DEMO',isin='ZZTEST000038')
    ft=('<title>Demo, DEMO:GER:EUR summary - FT.com</title>Price (EUR)</span>'
        '<span class="mod-ui-data-list__value">32.25</span>'
        '<div class="mod-disclaimer">Data delayed, as of Oct 31 2024 16:00 GMT.</div>')
    for bad in [dict(currency='USD'),dict(symbol='OTRO.DE'),dict(exchangeName='MCE'),dict(regularMarketPrice=-1),dict(regularMarketTime=9999999999)]:
        with patch.object(servidor,'market_page',side_effect=[market_json(**bad),ft]):
            q,error=servidor.fetch_quote(f)
            assert not error and q['precio']=='32.25' and q['fuente']=='Financial Times Xetra'
    with patch.object(servidor,'market_page',side_effect=[market_json(),ft]):
        assert not servidor.fetch_quote(dict(f,date='2024-11-01'))[0]
    with patch.object(servidor,'market_page') as get:
        assert not servidor.fetch_quote(dict(f,ticker='DEMO/OTRO'))[0]
        assert not servidor.fetch_quote(dict(f,exchange='desconocido'))[0]
        get.assert_not_called()
    with patch.object(servidor,'market_page',return_value=market_json(symbol='DEMO.MC',exchangeName='MCE')):
        assert servidor.fetch_quote(dict(f,asset='ACCION',exchange='Madrid'))[0]['fuente']=='Yahoo Finance Madrid'

def quote_format():
    code='ZZTEST000012'
    url='https://www.finect.com/fondos-inversion/'+code
    redirect=servidor.FinectRedirect().redirect_request
    def follow(src,target):
        return redirect(servidor.Request(src),None,301,'Moved',{},target)
    legit=url+'-Fondo_1'
    assert follow(url,legit).full_url==legit
    assert follow(legit,legit+'-extra') is None
    for bad in [legit.replace('https:','http:'),legit.replace('www.finect.com','www.finect.com.example.org'),
                legit.replace(code,'ZZTEST000020'),legit+'?a=2',legit+'/extra']:
        assert follow(url,bad) is None
    page='<title>'+code+' - Fondo</title>"offers":{"@type":"Offer","price":"10.1234","priceCurrency":"EUR"},"lastQuote":{"datetime":"2024-03-28T00:00:00.000Z","price":10.1234,"change":1}'
    assert servidor.parse_finect(page,code)['precio']=='10.1234'
    for old,new in [(code,'ZZTEST000020'),('2024-03','2099-03'),('EUR','USD'),('lastQuote','other'),('10.1234','9')]:
        try:
            servidor.parse_finect(page.replace(old,new,1),code)
        except ValueError:
            continue
        raise AssertionError('Cotización inválida aceptada')


if __name__=='__main__':
    quote_format()
    listed_quotes()
    for name,size in [('icon.png',(128,128)),('logo.png',(250,100))]:
        png=(servidor.ROOT/name).read_bytes()
        assert png.startswith(b'\x89PNG\r\n\x1a\n')
        assert struct.unpack('>II',png[16:24])==size
    with tempfile.TemporaryDirectory() as tmp:
        ingress(*history(Path(tmp)))
    with tempfile.TemporaryDirectory() as tmp:
        private_history(Path(tmp))
    print('OK · HA simulado, acceso, prefijos, actualización, reinicios y restauración')
