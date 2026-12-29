"""Prueba las siete vistas, sus enlaces y el calendario con un cierre parcial."""
from playwright.sync_api import sync_playwright
from entorno import instancia


def panel(p, url):
    errors=[]
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.goto(url)
    p.wait_for_selector('.dashboard')
    for w,h in [(390,844),(768,1024),(1280,720),(1366,768),(1440,900),(1920,1080)]:
        p.set_viewport_size(dict(width=w,height=h))
        assert p.evaluate('document.documentElement.scrollWidth <= innerWidth'),w
        if w>=1280:
            assert p.evaluate('document.documentElement.scrollHeight <= innerHeight'),w
    p.set_viewport_size(dict(width=390,height=844))
    for i,slug in enumerate(['patrimonio','inversiones','cuentas','rentabilidad','rentabilidad',
                             'rentabilidad','comparar','riesgo','objetivos','objetivos']):
        p.locator('.quick-link').nth(i).click()
        assert p.url.endswith('#'+slug)
        assert p.evaluate('document.documentElement.scrollWidth <= innerWidth'),slug
        p.locator('nav').get_by_text('Resumen').click()
    p.locator('nav').get_by_text('Rentabilidad').click()
    p.get_by_text('Calendario',exact=True).click()
    assert p.locator('tbody tr').count()==2
    assert '+10,48 %' in p.locator('.annual-total').last.inner_text()
    p.get_by_text('Euros',exact=True).click()
    assert '4.440,00' in p.locator('.annual-total').last.inner_text()
    p.select_option('.date select','13')
    assert p.locator('.future').count()==11
    assert '800,00' in p.locator('.annual-total').last.inner_text()
    p.locator('nav').get_by_text('Datos e informes').click()
    with p.expect_download() as download:
        p.get_by_text('Descargar CSV').click()
    assert len(download.value.path().read_text().splitlines())==7
    assert not errors,errors


if __name__=='__main__':
    with sync_playwright() as pw, instancia() as url:
        browser=pw.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
        page=browser.new_page()
        page.set_default_timeout(10000)
        panel(page,url)
        browser.close()
        print('Panel y calendario OK')
