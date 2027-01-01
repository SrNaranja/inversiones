"""Prueba las vistas con datos del motor, actualización 0.8 simulada y recuperación."""
import contextlib
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
from entorno import servidor, instancia
from importar_web import serve
import importador
import fondos


def coste_medio():
    def op(day,kind,units,value,account='A'):
        return dict(fecha_operacion='2024-01-'+day,cartera=account,isin='XX0000000010',
                    fondo='Ejemplo',tipo=kind,participaciones=str(units),neto=str(value),
                    traspaso_id='EXT-1' if kind.startswith('TRASPASO') else '',
                    comisiones='',gastos='',impuestos='',retenciones='')
    def panel(*ops,price='20'):
        periods,errors,_=fondos.evaluate(list(reversed(ops)),[dict(fecha_vl='2024-01-31',
            isin='XX0000000010',precio=price,fuente='Prueba')] if price else [])
        assert not errors,errors
        return fondos.panel_history(periods,list(reversed(ops)),[])[0]
    buys=[op('01','COMPRA',50,400),op('02','COMPRA',50,600)]
    sold=buys+[op('03','VENTA',50,750)]
    f=panel(*sold)['funds'][0]
    assert (f['average'],f['invested'],f['latent'],f['latentRate'])==('10.00','500.00','500.00','100.00')
    assert (f['sales'],f['gain'])==('250.00','750.00')
    closed=sold+[op('04','TRASPASO_SALIDA',50,450)]
    p=panel(*closed)
    assert p['transfers']=='-50.00' and p['invested']=='0.00' and p['latentRate'] is None
    assert p['funds'][0]['average'] is None and p['funds'][0]['gain']=='200.00'
    p=panel(*closed,op('05','COMPRA',10,200),op('06','DIVIDENDO',0,8),op('07','COMISION',0,2))
    assert p['invested']=='200.00' and p['funds'][0]['gain']=='206.00'
    assert panel(*sold,op('01','COMPRA',5,200,'B'))['invested']=='700.00'
    assert panel(*sold,price=None)['latent'] is None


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
        assert '128,00' in p.inner_text('.performance')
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
        assert '1.494,50' in p.inner_text('.wealth') and '134,00' in p.inner_text('.performance')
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
    assert 'Rentabilidad simple' in p.inner_text('.performance')
    assert 'enlazada' not in p.inner_text('.performance')
    simple=p.locator('.performance b').nth(2)
    assert simple.inner_text()==p.evaluate('rateText(current().latentRate)')
    original=p.inner_text('.wealth')
    scope=p.locator('.analysis-window')
    scope.get_by_role('button',name='3M',exact=True).click()
    assert p.evaluate('windowFor().list.length')==3
    assert 'Efectiva' in p.inner_text('.performance')
    year=p.evaluate('ledger.periods[12].month.slice(0,4)')
    scope.locator('select').select_option(year)
    assert p.evaluate('windowFor().list.every(x=>x.month.startsWith(analysisMode))')
    assert p.inner_text('.wealth')==original
    assert simple.inner_text()==p.evaluate('rateText(windowFor().list.at(-1).latentRate)')
    assert simple.inner_text()!=p.evaluate('rateText(current().latentRate)')
    scope.locator('select').select_option('custom')
    scope.get_by_label('Desde').select_option(index=15)
    scope.get_by_label('Hasta').select_option(index=17)
    assert p.evaluate('windowFor().list.length')==3
    dates=p.evaluate('windowFor().list.map(x=>x.month)')
    for view in (1,4,10,0):
        p.evaluate('i=>go(i)',view)
        assert scope.get_by_label('Desde').input_value()==dates[0]
        assert scope.get_by_label('Hasta').input_value()==dates[-1]
        if view==1:
            assert p.locator('.plot svg').count()==2
    p.reload()
    p.wait_for_selector('.month-change')
    assert p.evaluate('windowFor().list.map(x=>x.month)')==dates
    scope.get_by_role('button',name='12M',exact=True).click()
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
            if i==10:
                assert 'Rentabilidad acumulada enlazada' in p.inner_text('.performance')
                assert p.evaluate("Math.abs(bookGrowth([{month:'2025-01',rate:10},{month:'2025-02',rate:-10}])+.01)<1e-10")
                assert 'TWR acumulada' in text and '19,37' in text
            if i==11:
                assert p.locator('tbody tr').count()==3
    p.evaluate('go(1)')
    p.click('.kpi-guide > summary')
    assert 'Periodo de análisis' in p.inner_text('.kpi-guide')
    assert 'Plusvalía latente' in p.inner_text('thead')
    p.locator('tbody input[type=checkbox]').first.check()
    assert 'Selección · 1' in p.inner_text('#content')
    p.locator('tbody input[type=checkbox]').nth(1).check()
    assert 'Selección · 2' in p.inner_text('#content')
    p.get_by_role('button',name='Ver todos',exact=True).click()
    p.locator('tbody button').first.click()
    assert 'Coste medio' in p.inner_text('dialog[open]')
    assert 'Anualizada' in p.inner_text('thead') and 'TIR personal' in p.inner_text('thead')
    assert p.locator('dialog .rate-track').count()==2 and ' pp' in p.inner_text('dialog[open]')
    for period in ('3M','6M','1A','3A','Inicio'):
        p.locator('dialog .analysis-window').get_by_role('button',name=period,exact=True).click()
        assert p.locator('#fund-plot svg').count()==1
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


def diferencia(p,url):
    p.goto(url+'#importar')
    original=(servidor.ROOT/'ejemplos'/'MyInvestor-2024-03.csv').read_bytes()
    data=original.replace(b';116;INT-MARZO',b';116.35;INT-MARZO',1)
    p.set_input_files('#monthly-file',dict(name='demo.csv',mimeType='text/csv',buffer=data))
    p.wait_for_selector('#reviewed')
    assert 'Diferencia pendiente -0,35 €' in p.inner_text('#review')
    assert 'Valor provisional' in p.inner_text('#review')
    p.check('#reviewed')
    p.click('#confirm')
    p.click('#csv-saved .link')
    assert '470,00' in p.inner_text('.wealth')
    assert 'Patrimonio provisional' in p.inner_text('.wealth')
    assert 'Provisional' in p.inner_text('#statusLine')
    assert '20,00' in p.inner_text('.performance')
    assert p.locator('.plot svg').count()
    p.reload()
    p.wait_for_selector('.dashboard')
    assert '20,00' in p.inner_text('.performance')
    p.click('.alerts button')
    assert 'Diferencia pendiente -0,35 €' in p.inner_text('#content')
    p.fill('[name=searchText]','xx0000000010')
    assert p.locator('tbody tr').count()==2
    p.select_option('[name=kind]','COMPRA')
    assert p.locator('tbody tr').count()==1
    p.locator('tbody button').first.click()
    assert 'D05' in p.inner_text('dialog[open]')
    p.keyboard.press('Escape')
    p.get_by_text('Limpiar filtros').click()
    p.fill('[name=from]','2024-03-12')
    p.fill('[name=to]','2024-03-19')
    assert p.locator('tbody tr').count()==2
    p.get_by_role('button',name='Neto',exact=True).click()
    assert '116,35' in p.locator('tbody tr').first.inner_text()
    p.get_by_text('Marcar como revisada').click()
    p.wait_for_selector('text=Reabrir')
    p.reload()
    p.wait_for_selector('text=Reabrir')
    assert not p.evaluate('pendingTransfers(current())')
    assert p.evaluate("pendingTransfers({issues:[current().issues[0]+' cambio']})")
    p.get_by_text('Reabrir').click()
    p.wait_for_selector('text=Marcar como revisada')
    assert p.evaluate('pendingTransfers(current())')


def incomplete(p,url):
    p.goto(url+'#importar')
    # Compatibilidad con la primera versión, que solo incluía ejecuciones.
    original=(servidor.ROOT/'ejemplos'/'MyInvestor-2024-03.csv').read_bytes().splitlines()[:5]
    p.set_input_files('#monthly-file',dict(name='demo.csv',mimeType='text/csv',buffer=b'\n'.join(original)))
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
    p.click('#exit-import')
    p.click('dialog .primary')
    p.wait_for_selector('#undo')
    assert p.request.get(url+'api/fondos').json()['counts']['mov']==4
    assert not p.request.get(url+'api/demo').json()
    p.click('#undo')
    p.check('#reviewed')
    p.click('#confirm')
    p.wait_for_selector('text=Lote 2 guardado')
    p.evaluate('go(0)')
    assert p.locator('.date option').count()==13


def tir_con_cobros(p):
    # Dos periodos de 365 días. El dividendo del primer año y los cobros
    # finales equivalen a una rentabilidad anual del 10 %.
    p.evaluate("""()=>{
      const day=86400000, y=365*day
      const check=(v,msg)=>{if(!v) throw Error(msg)}
      const near=(a,b)=>a!=null&&Math.abs(a-b)<1e-9
      check(near(tirPersonal([[0,100],[y,-10],[2*y,-50]],2*y,60),.1),'venta parcial')
      check(near(tirPersonal([[0,100],[y,-10],[2*y,-110]],2*y,0),.1),'venta total')
      check(near(tirPersonal([[0,100],[y,-20],[y,10]],2*y,110),.1),'mismo día')
      check(near(tirPersonal([[0,100],[y,-80]],2*y,0),-.2),'pérdida')
      check(tirPersonal([[0,100],[day,-120]],2*y,0)===null,'venta temprana')
      check(resultadoTir([[0,100],[y,-230],[2*y,132]],2*y,0).reason==='Varias TIR posibles','dos raíces')
      check(resultadoTir([[0,100],[y,-10],[2*y,100]],2*y,0).reason==='Sin solución','sin raíz')
      const previous=ledger
      const original=end
      try{
        const f={isin:'XX0000000010',value:'110',rate:0,price:'11',date:'2027-01-31'}
        ledger={ops:[{isin:f.isin,tipo:'TRASPASO_ENTRADA',fecha_operacion:'2026-01-31',neto:'100',precio:'10',participaciones:'10'}],
          periods:Array.from({length:13},(_,i)=>({month:new Date(Date.UTC(2026,i,1)).toISOString().slice(0,7),
            funds:[{...f,rate:i===12?10:0}]}))}
        end=12
        check(near(fundReturns(f).annual,.10)&&near(fundReturns(f).tir,.10),'año sin índice')
        ledger.periods[3].funds[0].rate=null
        check(near(fundReturns(f).annual,.10)&&near(fundReturns(f).tir,.10),'solo se necesitan extremos')
        ledger.ops.push({isin:f.isin,tipo:'COMPRA',fecha_operacion:'2026-07-01',neto:'100',precio:'10',participaciones:'10'})
        const more=fundReturns({...f,value:'220'})
        check(near(more.annual,.1)&&more.tir>.10&&near(more.gap,(more.tir-.1)*100),'aportaciones y puntos')
        check(fundReturns({...f,date:'2026-06-01'}).gap===null,'precio anterior a compra')
        ledger.ops.pop()
        ledger.ops.push({isin:f.isin,tipo:'DIVIDENDO',fecha_operacion:'2026-08-01',neto:'8',bruto:'10'})
        check(fundReturns(f).annual===null&&fundReturns(f).tir>.1,'dividendo sin VL')
        ledger.quotes=new Map([[f.isin,new Map([['2026-08-01',10]])]])
        check(near(fundReturns(f).annual,.21),'reinversión bruta')
        ledger.ops.pop()
        check(fundReturns({...f,closed:true,value:'0'}).annual===null,'sin salida')
        ledger.ops.push({isin:f.isin,tipo:'VENTA',fecha_operacion:'2027-01-31',precio:'11',neto:'110',participaciones:'10'})
        check(near(fundReturns({...f,closed:true,value:'0'}).gap,0),'venta total')
        ledger.ops.pop()
        end=4
        check(fundReturns({...f,date:'2026-05-31'}).tir===null,'menos de un año')
        const holding=(price,date)=>({...f,units:'10',price:String(price),date,value:String(price*10)})
        const base=holding(10,'2026-07-31'),final=holding(10.5,'2026-10-30')
        ledger={ops:[{isin:f.isin,tipo:'COMPRA',fecha_operacion:'2025-01-01',neto:'75',precio:'7.5',participaciones:'10'}],
          periods:[base,holding(10,'2026-08-31'),holding(10,'2026-09-30'),final].map(x=>({
            month:x.date.slice(0,7),funds:[x],capital:'75',closing:x.value}))}
        end=3
        const short=windowFor('3'),result=fundReturns(final,short)
        check(result.effective&&near(result.tir,.05)&&near(result.annual,.05)&&result.gap===0&&result.profit===5,'tres meses sin movimientos')
        const stats=periodStats(short)
        check(stats.profit===5&&stats.net===0&&near(stats.tir.rate,.05),'saldo inicial del periodo')
        check(near(resultadoTir([[0,100],[45*day,110]],90*day,242,true).rate,.21),'tasa efectiva con aportación')
        base.price=null
        check(fundReturns(final,short).gap===null,'sin VL inicial')
        const row=(fecha_operacion,tipo,neto,traspaso_id='')=>({fecha_operacion,tipo,neto,traspaso_id})
        end=0
        ledger={periods:[{month:'2023-12',closing:'60'}],ops:[
          row('2021-12-31','COMPRA',99),row('2021-12-31','COMISION',1),
          row('2022-01-03','TRASPASO_SALIDA',40,'INT'),row('2022-01-09','TRASPASO_ENTRADA',40,'INT'),
          row('2022-12-31','DIVIDENDO',10),row('2023-12-31','VENTA',50),row('2024-01-02','COMPRA',500)]}
        check(near(bookTir().rate,.1),'flujos del libro')
        ledger.periods[0].closing=null
        check(bookTir().rate===null,'sin precio')
        ledger.periods[0].closing='60'
        ledger.ops.push(row('2022-01-01','TRASPASO_ENTRADA',40,'EXT-1'))
        check(near(bookTir().rate,tirPersonal([[Date.UTC(2021,11,31),100],[Date.UTC(2022,0,1),40],
          [Date.UTC(2022,11,31),-10],[Date.UTC(2023,11,31),-50]],Date.UTC(2023,11,31),60)),'entrada externa')
        ledger.ops.push(row('2022-01-01','TRASPASO_SALIDA',40,'EXT-2'))
        check(near(bookTir().rate,.1),'salida externa')
        ledger={periods:['02','03','04','05','06'].map(m=>({month:'2001-'+m})),balances:new Map()}
        const account=cents=>({name:'Demo',type:'Ahorro',cents,id:1})
        ledger.balances.set('2001-03',[account(100)])
        ledger.balances.set('2001-05',[account(500)])
        check(!hasCash(0)&&!hasCash(4),'sin extrapolar')
        check(accountsAt(2)[0].estimated&&cash(2)===3,'interpolado')
        ledger.balances.set('2001-04',[account(200)])
        check(!accountsAt(2)[0].estimated&&cash(2)===2,'saldo real')
        check(fundClass({asset:'ETC',name:'Oro físico'})==='oro','oro')
        check(fundClass({asset:'ETP',name:'Bitcoin en euros'})==='cripto','cripto')
        check(fundClass({asset:'ACCION',name:'Gold Mining'})==='variable','empresa minera')
        const statsGroup=groupStats([{invested:'100',value:'150'},{invested:'400',value:'400'}])
        check(statsGroup.latentRate===10&&statsGroup.latent===50,'rentabilidad sobre coste conjunto')
        check(groupStats([{invested:'20',value:null}]).latentRate===null,'grupo sin precio')
        check(inferredClass('Fondo Equity')==='variable'&&inferredClass('Crédit Short EUR')==='fija','clases')
        check(inferredClass('Mixto Equity')==='pendiente'&&inferredClass('Desconocido')==='pendiente','ambiguos')
      }finally{ledger=previous;end=original}
    }""")


if __name__=='__main__':
    coste_medio()
    with sync_playwright() as pw, tempfile.TemporaryDirectory() as folder:
        browser=pw.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
        p=browser.new_page()
        p.set_default_timeout(12000)
        errors=[]
        p.on('pageerror',lambda e: errors.append(str(e)))
        restore(p,folder)
        tir_con_cobros(p)
        print('Migración y restauración correctas',flush=True)
        with instancia() as url:
            long_example(p,url)
        with instancia() as url:
            diferencia(p,url)
        with instancia() as url:
            incomplete(p,url)
        assert not errors,errors
        browser.close()
        print('Panel conectado OK')
