"""Prueba de navegador opcional. Requiere pip install playwright; playwright install chromium.
Ejecutar en otra terminal: python -m http.server 8000 --bind 127.0.0.1
Luego: python tests/browser_smoke.py
"""
from playwright.sync_api import sync_playwright
import os, tempfile
URL=os.environ.get('QD_URL','http://127.0.0.1:8000/')
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True)
    page=browser.new_page(viewport={'width':1280,'height':800})
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(URL)
    page.locator('#new-career-form').wait_for()
    page.locator('[name=manager]').fill('Control Uno')
    page.locator('#new-career-form button[type=submit]').click()
    page.get_by_text('Carrera creada y guardada',exact=False).wait_for()
    page.locator('[data-act=new]').first.click()
    page.locator('#new-career-form').wait_for()
    page.locator('[name=manager]').fill('Control Dos')
    page.locator('#new-career-form button[type=submit]').click()
    page.locator('[data-act=nav][data-id=saves]').first.click()
    page.get_by_text('Control Uno').wait_for()
    page.get_by_text('Control Dos').wait_for()
    page.locator('[data-act=save]').first.click()
    page.locator('[data-act=backups]').first.click()
    page.locator('[data-act=restore-backup]').first.wait_for()
    page.once('dialog',lambda dialog:dialog.accept())
    page.locator('[data-act=restore-backup]').first.click()
    page.get_by_text('Respaldo recuperado como una nueva carrera',exact=False).wait_for()
    # Reproduce el límite anterior de 12 MiB con un JSON válido y una copia exportada por la interfaz.
    page.locator('[data-act=nav][data-id=saves]').first.click()
    before_import=page.locator('[data-act=load]').count()
    with page.expect_download() as exported:
        page.locator('[data-act=export]').first.click()
    with open(exported.value.path(),'rb') as original, tempfile.NamedTemporaryFile(mode='wb',suffix='.json',delete=False) as large:
        large.write(b' ' * (13 * 1024 * 1024))
        large.write(original.read())
        large_path=large.name
    try:
        page.locator('#import-save').set_input_files(large_path)
        page.get_by_text('Importado como carrera nueva con su propio identificador.').wait_for()
        page.locator('[data-act=nav][data-id=saves]').first.click()
        assert page.locator('[data-act=load]').count() == before_import + 1
    finally:
        os.unlink(large_path)
    with tempfile.NamedTemporaryFile(mode='w',suffix='.json',delete=False) as f:
        f.write('{json inválido')
        path=f.name
    try:
        page.locator('#import-save').set_input_files(path)
        page.get_by_text('El archivo no contiene un JSON válido',exact=False).wait_for()
    finally:
        os.unlink(path)
    page.set_viewport_size({'width':390,'height':844})
    page.wait_for_timeout(100)
    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'), 'Desbordamiento móvil'
    assert not errors,errors
    print('PASS: navegador, carreras, respaldos, importación y móvil')
    browser.close()
