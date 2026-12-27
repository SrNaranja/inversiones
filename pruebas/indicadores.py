"""Verifica los indicadores de una cartera, la navegación y la persistencia."""
from playwright.sync_api import sync_playwright
from entorno import instancia


def verify(p, url):
    p.set_default_timeout(6000)
    errors=[]
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.goto(url)
    p.wait_for_selector('.performance')
    assert p.evaluate("Math.abs(tirPersonal([[0,100]],365*86400000,110)-.10)<1e-10")
    assert p.evaluate("tirPersonal([[0,100]],31*86400000,110)===null")
    assert p.evaluate("Math.abs(analizarCaidas([1,1.2,.9,1,1.2]).peor+.25)<1e-10")
    assert p.evaluate("analizarCaidas([1,1.2,.9,1,1.2]).meses===2")
    assert p.evaluate("volatilidad(Array(12).fill(0))===0")
    assert p.evaluate("calcularIndicadores(end,plan).cobertura===7.5")
    assert p.evaluate("calcularIndicadores(end,plan).cumplimiento===100")
    assert '59.890' in p.inner_text('.wealth')
    assert '48.640' in p.inner_text('.wealth')
    assert '11.250' in p.inner_text('.wealth')
    assert p.locator('.quick-link').count()==10
    assert p.locator('nav button').count()==7
    assert p.locator('table').count()==0
    p.locator('.health button').first.click()
    assert p.locator('.risk-card').count()==2
    p.locator('nav').get_by_text('Inversiones',exact=True).click()
    assert p.locator('.positions tbody tr').count()==6
    assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
    p.locator('nav').get_by_text('Planificación').click()
    p.fill('[name=variable]','50')
    p.locator('#goal-form button').click()
    assert '100 %' in p.inner_text('#goal-form [role=alert]')
    p.fill('[name=fija]','35')
    p.fill('[name=gastos]','1000')
    p.fill('[name=mensual]','1000')
    p.select_option('[name=indice]','1')
    p.locator('#goal-form button').click()
    p.wait_for_selector('#saved-goals')
    p.reload()
    p.wait_for_selector('.kpi-cards')
    assert '11,3 meses' in p.inner_text('.kpi-cards')
    assert '50,00 %' in p.inner_text('.kpi-cards')
    p.locator('nav').get_by_text('Resumen').click()
    assert 'S&P 500' in p.inner_text('.performance')
    assert 'Pendiente de aportar' in p.inner_text('.alerts')
    p.locator('nav').get_by_text('Movimientos').click()
    assert p.locator('tbody tr').count()==6
    assert not p.locator('.filter').count()
    assert not errors,errors


if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
        for width in (390,768,1440):
            p=browser.new_page(viewport=dict(width=width,height=950))
            with instancia() as url:
                verify(p,url)
            print(width,'OK', flush=True)
            p.close()
        browser.close()
