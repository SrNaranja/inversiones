"""Prueba de interfaz para el escenario ficticio de web/demo.js."""
from datetime import date, timedelta
from decimal import Decimal
from playwright.sync_api import sync_playwright
from entorno import instancia


def euros(s):
    return Decimal(s.split("€")[0].strip().replace(".", "").replace(",", "."))


def amount_list(locator):
    return list(map(euros, locator.all_text_contents()))


def check_width(page):
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    assert page.evaluate("""[...document.querySelectorAll('.scroll')].every(
        el => el.scrollWidth <= el.clientWidth + 1)"""), page.url


def check_page(page,url):
    page.set_default_timeout(4000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(url)
    page.wait_for_selector(".wealth")
    assert page.locator('.plot svg').count()
    nav = lambda title: page.locator('nav').get_by_text(title, exact=True).click()
    close_values = {}
    for t in range(12, 25):
        page.select_option('select', str(t))
        expected = date(2024 + t // 12, t % 12 + 1, 1) - timedelta(days=1)
        assert expected.strftime('%-d/%-m/%Y') in page.inner_text('#statusLine')
        assert str(expected.year) in page.inner_text('option:checked')
        assert page.locator('.quick-charts section').count() == 2
        total, close_values[t], liquid = amount_list(page.locator('.wealth b'))
        assert total == close_values[t] + liquid
        assert page.locator('table').count() == 0
        check_width(page)
        nav('Inversiones')
        rows = page.locator('.positions tbody tr')
        assert rows.count() == 6 and rows.filter(has_text='Metal').count() == 1
        assert sum(amount_list(rows.locator('td:nth-child(5)'))) == close_values[t]
        check_width(page)
        nav('Resumen')

    assert close_values[12] == 38200 and close_values[24] == 48640
    nav('Rentabilidad')
    assert page.locator('.bars button').count() == 12
    page.locator('.bars button').nth(1).click()
    assert 'Febrero 2025' in page.inner_text('.readout')
    page.get_by_text("Todo", exact=True).click()
    page.locator('.plot').press('ArrowLeft')
    assert 'Noviembre 2025' in page.inner_text('.tip')
    nav('Inversiones')
    page.locator('#sort-name').click()
    assert page.locator('td button').first.inner_text().startswith('Brisa')
    page.locator('button.allocation').nth(1).click()
    assert page.locator('tbody tr').count() == 1
    assert 'MyInvestor Metal' in page.inner_text('tbody')
    page.locator('td button').first.click()
    assert 'Valor de la cartera gestionada' in page.inner_text('dialog')
    page.keyboard.press('Escape')

    for i, count in enumerate([6, 2, 1, 1, 2]):
        page.locator('.filter button').nth(i).click()
        rows = page.locator('tbody tr')
        assert rows.count() == count
        if i:
            assert set(rows.locator('.type').all_text_contents()) == [{'Fondo'}, {'Cartera'}, {'ETF'}, {'Acción'}][i-1]
        assert sum(amount_list(rows.locator('td:nth-child(5)'))) == euros(page.inner_text('tfoot td:nth-child(5)'))
        check_width(page)

    nav('Movimientos')
    assert sum(amount_list(page.locator('tbody td:last-child'))) == 500
    check_width(page)
    nav('Datos e informes')
    assert '48.640' in page.inner_text('pre') and '59.890' in page.inner_text('pre')
    check_width(page)
    nav('Patrimonio')
    for t, invested in close_values.items():
        page.select_option('select', str(t))
        total, portfolio, liquid = amount_list(page.locator('.wealth b'))
        assert portfolio == invested == sum(amount_list(page.locator('.wealth-grid td:nth-child(2)')))
        assert liquid == sum(amount_list(page.locator('#content > .table td:nth-child(2)')))
        assert liquid == 7650 + 150*t and total == portfolio + liquid
        check_width(page)
    page.locator('.plot').press('ArrowLeft')
    assert 'Líquido' in page.inner_text('.tip')
    page.locator('.wealth-grid button.name').last.click()
    assert page.locator('tbody tr').count() == 2
    assert 'Acción' in page.inner_text('tbody')
    page.go_back()
    assert page.locator('.wealth').is_visible()
    assert not errors, errors


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
        for width in (390, 768, 1440):
            page = browser.new_page(viewport=dict(width=width, height=950))
            with instancia() as url:
                check_page(page,url)
            print(width, 'OK', flush=True)
            page.close()
        browser.close()
