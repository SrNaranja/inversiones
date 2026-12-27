"""CSV mensual ficticio de Dot. Verifica selección, arrastre y detección de duplicados."""
from playwright.sync_api import sync_playwright
from entorno import instancia, servidor


def monthly(page, url):
    errors=[]
    page.on('pageerror',lambda err:errors.append(str(err)))
    page.goto(url+'#importar')
    page.wait_for_selector('#choose')
    assert not page.locator('#csv-mov').is_visible()
    for path in ('Instrucciones-Dot.txt','MyInvestor-2024-03.csv'):
        with page.expect_download() as downloaded:
            page.locator(f'a[href="{path}"]').click()
        assert downloaded.value.suggested_filename==path
        if path.endswith('txt'):
            guide=downloaded.value.path().read_text()
        else:
            text=downloaded.value.path().read_text()
    assert text in guide
    assert text==(servidor.ROOT/'ejemplos'/'MyInvestor-2024-03.csv').read_text()
    for width in [390,768,1440]:
        page.set_viewport_size(dict(width=width,height=880))
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        page.click('#monthly-example')
        page.wait_for_selector('#confirm')
        assert page.locator('.dot-lines li').count()==11
        assert '450,00' in page.inner_text('#review')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        page.click('#back')
    assert page.request.get(url+'api/fondos').json()['revision']==0
    def load(value,filename='MyInvestor-2024-03.csv'):
        page.set_input_files('#monthly-file',dict(name=filename,mimeType='text/csv',buffer=value.encode()))
    calls=[]
    page.on('request',lambda r:calls.append(r.method))
    for value,filename in [(text,'MyInvestor-2024-02.csv'),(text,'datos.zip'),
                           (text.replace('XX','ZZ'),'demo.csv'),(text.replace('2024-03-04','2024-04-04'),'demo.csv'),
                           ('sin cabecera','demo.csv')]:
        load(value,filename)
        page.wait_for_selector('#csv-alert')
        assert not page.locator('#confirm').count()
    assert 'POST' not in calls
    load(text)
    page.click('#confirm')
    page.wait_for_selector('#csv-saved [role=status]')
    assert '4 movimientos guardados' in page.inner_text('#csv-saved')
    assert '470,00' in page.inner_text('#csv-detail')
    assert '(5)' in page.inner_text('#stored-quotes summary')
    assert 'Movimientos de marzo' in page.inner_text('#csv-detail')
    page.reload()
    page.wait_for_selector('#drop-zone')
    page.evaluate("""text=>{
      const transfer=new DataTransfer()
      transfer.items.add(new File([text],'MyInvestor-2024-03.csv',{type:'text/csv'}))
      document.querySelector('#drop-zone').dispatchEvent(new DragEvent('drop',{dataTransfer:transfer}))
    }""",text)
    page.wait_for_selector('#month-review')
    assert 'Ya está importado' in page.inner_text('#review')
    assert not page.locator('#confirm').count()
    page.click('#back')
    load(text.replace(';330;0;',';340;0;'))
    page.wait_for_selector('#month-review')
    assert not page.locator('#confirm').count()
    assert 'Clave repetida' in page.inner_text('#month-review')
    page.click('#back')
    load(text+text.splitlines()[1].replace(';D05;',';D09;')+'\n')
    page.wait_for_selector('#confirm')
    assert page.inner_text('#confirm')=='Importar 1 movimiento'
    page.click('#confirm')
    page.wait_for_selector('#csv-saved [role=status]')
    assert page.request.get(url+'api/fondos').json()['counts']['mov']==5
    page.reload()
    page.wait_for_selector('#choose')
    price=text.splitlines()[5].replace(';117;', ';118;')
    load(text.splitlines()[0]+'\n'+price)
    page.wait_for_selector('#reviewed')
    assert page.is_disabled('#confirm')
    page.check('#reviewed')
    page.click('#confirm')
    page.wait_for_selector('#csv-saved [role=status]')
    saved=page.request.get(url+'api/fondos').json()
    assert saved['counts']['mov']==5 and saved['counts']['vl']==2
    assert len(saved['extra'])==5 and saved['periods'][0]['closing']=='826.00'
    assert not errors,errors


if __name__=='__main__':
    with sync_playwright() as pw, instancia() as url:
        browser=pw.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
        page=browser.new_page()
        page.set_default_timeout(10000)
        monthly(page,url)
        browser.close()
        print('Flujo mensual de Dot OK')
