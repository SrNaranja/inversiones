"""Prueba las fórmulas y la vista de rentabilidad con datos de demostración."""
import math
from playwright.sync_api import sync_playwright
from entorno import instancia


def formulas(page):
    # Sin movimientos, dos años al 10 % dan un 21 % bruto y un 10 % anual.
    actual = page.evaluate("""() => {
        const factor=acumular([.1,.1]).at(-1)
        return [factor, anualizar(factor,24), anualizar(1.05,12),
          rendimientoMensual(100,160,50,15,30), rendimientoMensual(100,150,50,5,31),
          anualizar(.81,24), anualizar(.95,11), rendimientoMensual(0,0,0,1,30),
          acumular([.1,null,.05]), acumular([.1,-.1]).at(-1)]
    }""")
    for value, expected in zip(actual, [1.21,.1,.05,.08,0,-.1,None,None,None,.99]):
        if expected is None:
            assert value is None
        else:
            assert math.isclose(value, expected, abs_tol=1e-10)
    # La elección del índice no modifica los otros dos resultados.
    values = page.evaluate("""()=>benchmarks.map((_,i)=>{
        comparisonState.benchmark=i
        return compareSeries().map(s=>s.gross)
    })""")
    assert len({s[2] for s in values}) == 7
    assert len({(s[0],s[1]) for s in values}) == 1
    page.evaluate('comparisonState.benchmark=0')


def exercise(page, width,url):
    page.set_default_timeout(4000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(url+'#comparar')
    page.wait_for_selector('.return-plot')
    formulas(page)
    assert page.locator('.return-plot polyline').count() == 3
    assert '10,87 %' in page.inner_text('.annual')
    assert '22,93 %' in page.inner_text('tbody')
    page.locator('.return-plot').press('Home')
    assert 'Diciembre 2023' in page.inner_text('.tip')
    assert page.inner_text('.tip').count('0,00 %') == 3
    page.get_by_text('Base 100',exact=True).click()
    page.locator('.return-plot').press('End')
    assert '122,93' in page.inner_text('.tip')
    page.locator('.series-key button').first.click()
    assert page.locator('.return-plot polyline').count() == 2
    for i in range(7):
        page.select_option('select[data-control=benchmark]',str(i))
        assert page.locator('.annual-bars b').count()==3
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        assert page.evaluate('document.querySelector(".scroll").scrollWidth <= document.querySelector(".scroll").clientWidth+1')
    page.select_option('select[data-control=other]', '2')
    assert page.locator('.return-plot polyline').count()==4
    assert page.locator('tbody tr').count()==4
    page.select_option('select[data-control=other]', '-1')
    page.select_option('select[data-control=benchmark]', '1')
    assert 'S&P 500' in page.inner_text('tbody')
    for period in ['1M','3M','6M']:
        page.get_by_text(period,exact=True).click()
        assert '12 meses' in page.inner_text('.short-period')
        assert page.inner_text('tbody').count('—') == 3
    page.locator('.short-period button').click()
    page.select_option('.date select','12')
    for row in page.locator('tbody tr').all():
        assert row.locator('td').nth(1).inner_text() == row.locator('td').nth(2).inner_text()
    page.get_by_text('Desde inicio',exact=True).click()
    page.select_option('.date select','24')
    page.locator('nav').get_by_text('Inversiones',exact=True).click()
    page.get_by_text('MyInvestor Metal',exact=False).first.click()
    page.locator('.compare-now').click()
    assert page.url.endswith('#comparar') and 'MyInvestor Metal' in page.inner_text('tbody')
    assert 'S&P 500' in page.inner_text('.series-key')
    page.evaluate("benchmarks[1][1][12]=null;render()")
    assert 'Sin periodo común' in page.inner_text('#content')
    assert not errors, errors
    print(width, 'OK',flush=True)


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
        for width in (390, 768, 1440):
            p=browser.new_page(viewport=dict(width=width,height=950))
            with instancia() as url:
                exercise(p,width,url)
            p.close()
        browser.close()
