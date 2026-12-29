"""Comprobaciones del prototipo de reparto, cuentas y riesgo."""
from playwright.sync_api import sync_playwright
from entorno import instancia


def exercise(p,url):
    p.set_default_timeout(4500)
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.goto(url+'#patrimonio')
    p.wait_for_selector('.wealth')

    def switch(name):
        p.locator('.wealth-tabs').get_by_text(name,exact=True).click()
        assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert p.evaluate("[...document.querySelectorAll('.scroll')].every(e=>e.scrollWidth<=e.clientWidth+1)")

    def save(amount):
        p.fill('input[name=amount]',amount)
        p.get_by_text('Guardar saldo',exact=True).click()
        p.wait_for_function("""!document.querySelector('dialog[open]') || document.querySelector('dialog [role=alert]').textContent.length > 0""")

    assert p.evaluate("""()=>[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24].every(t=>{
      const parts=allocationAt(t)
      return Math.abs(parts.reduce((sum,c)=>sum+c.amount,0)-wealth(t))<1e-8 &&
        Math.abs(parts.reduce((sum,c)=>sum+c.weight,0)-100)<1e-8 &&
        Math.abs(parts[0].amount+parts[1].amount-values[t])<1e-8
    })""")
    switch('Distribución')
    assert p.locator('.month-stack').count()==12
    assert '69,70 %' in p.inner_text('.mix-list')
    p.locator('.month-stack').first.click()
    assert 'Enero 2025' in p.inner_text('#mix-readout')
    p.get_by_text('Ver riesgo →',exact=True).click()
    assert p.evaluate('[riskAt(end,true).score,riskAt(end,false).score,riskAt(end,false).loss]') == [4,5,10780.48]
    p.locator('nav').get_by_text('Patrimonio',exact=True).click()
    switch('Cuentas')
    p.locator('.account-item button').first.click()
    save('-30')
    assert p.locator('dialog [role=alert]').is_visible()
    save('25.000,25')
    assert '34.000,25' in p.inner_text('.wealth')
    p.reload()
    p.wait_for_selector('.account-item')
    assert '34.000,25' in p.inner_text('.wealth')
    p.select_option('.date select','23')
    assert '11.100,00' in p.inner_text('.wealth')
    p.select_option('.date select','24')
    switch('General')
    assert '82.640,25' in p.inner_text('.wealth')
    switch('Distribución')
    assert '34.000,25' in p.inner_text('.mix-list')
    p.get_by_text('Ver riesgo →',exact=True).click()
    assert p.evaluate('[riskAt(end,true).score,riskAt(end,false).score]') == [3,5]
    p.locator('nav').get_by_text('Patrimonio',exact=True).click()
    switch('Cuentas')
    p.get_by_text('+ Añadir cuenta',exact=True).click()
    p.fill('input[name=alias]','Cuenta diaria')
    save('1000.20')
    assert 'Ya hay' in p.inner_text('dialog [role=alert]')
    p.fill('input[name=alias]','Ficticia & ocio')
    save('1000.20')
    assert '35.000,45' in p.inner_text('.wealth')
    assert 'Ficticia & ocio' in p.inner_text('.account-editor')
    p.locator('.account-item button').last.click()
    p.locator('#remove-account').click()
    p.locator('#confirm-remove').click()
    p.locator('dialog').wait_for(state='hidden')
    assert '34.000,25' in p.inner_text('.wealth')
    p.locator('nav').get_by_text('Datos e informes',exact=True).click()
    assert '82.640,25' in p.inner_text('pre')
    p.locator('nav').get_by_text('Patrimonio',exact=True).click()
    switch('Cuentas')
    for button in p.locator('.account-item button').all():
        button.click()
        save('0')
    assert p.evaluate('cash(end)') == 0
    assert p.evaluate('riskAt(end,true).score===riskAt(end,false).score')
    assert not errors, errors


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
        for width in (390,768,1440):
            page = browser.new_page(viewport=dict(width=width,height=950))
            with instancia() as url:
                exercise(page,url)
            print(width,'OK',flush=True)
            page.close()
        browser.close()
