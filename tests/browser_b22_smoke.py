"""Prueba de navegador B2.2 (Chromium + Playwright). Sin servidor gracias al route handler.
Si este entorno bloquea la navegación, ejecutar en una máquina con Chromium sin esa política.
"""
from pathlib import Path
from urllib.parse import urlparse, unquote
import mimetypes, os
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parent.parent

def serve_local(route):
    path=unquote(urlparse(route.request.url).path).lstrip('/') or 'index.html'
    file=(ROOT/path).resolve()
    if not file.is_relative_to(ROOT) or not file.is_file():
        route.fulfill(status=404,body='Not found')
        return
    route.fulfill(status=200,body=file.read_bytes(),content_type=mimetypes.guess_type(file.name)[0] or 'application/octet-stream')

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
    page=browser.new_page(viewport={'width':1280,'height':900})
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.route('https://quisqueya.test/**',serve_local)
    page.goto('https://quisqueya.test/',wait_until='networkidle',timeout=15000)
    page.locator('[data-act="nav"][data-id="lab"]').click()
    page.get_by_role('heading',name='Laboratorio de partidos').wait_for()
    page.get_by_role('button',name='Iniciar partido').click()
    page.locator('#lab-target').select_option('ZONE')
    page.locator('#lab-approach').select_option('AGGRESSIVE')
    page.locator('[data-act="lab-sim"][data-id="FOUR_SEAM"]').click()
    page.get_by_text('ÚLTIMO LANZAMIENTO AUTOMÁTICO').wait_for()
    before=int(page.locator('.statline').filter(has_text='Lanzamientos por equipo').locator('strong').inner_text().split(' local')[0])
    if page.get_by_text('Contacto válido pendiente:').count():
        assert page.locator('[data-act="lab-sim"][data-id="AUTO"]').is_disabled()
        page.locator('[data-act="lab-play"][data-id="SINGLE"]').click()
        after=int(page.locator('.statline').filter(has_text='Lanzamientos por equipo').locator('strong').inner_text().split(' local')[0])
        assert before==after,'El contacto se contabilizó dos veces'
    page.get_by_role('button',name='Guardar laboratorio').click()
    page.reload(wait_until='networkidle')
    page.locator('[data-act="nav"][data-id="lab"]').click()
    page.get_by_text('ÚLTIMO LANZAMIENTO AUTOMÁTICO').wait_for()
    page.get_by_role('button',name='Pausar',exact=True).click()
    page.get_by_role('button',name='Reanudar',exact=True).click()
    page.set_viewport_size({'width':390,'height':844})
    page.locator('[data-act="nav"][data-id="saves"]').click()
    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth+3'), 'Desbordamiento móvil'
    assert not errors, f'Errores JavaScript: {errors}'
    print('BROWSER_B22_OK: selección de pitcheo, resultados, guardado, recuperación, controles y móvil')
    browser.close()
