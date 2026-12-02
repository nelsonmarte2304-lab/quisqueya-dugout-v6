"""Smoke test visual del laboratorio (requiere Chromium sin bloqueo de navegación)."""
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
    content_type=mimetypes.guess_type(file.name)[0] or 'application/octet-stream'
    route.fulfill(status=200,body=file.read_bytes(),content_type=content_type)

try:
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
        page=browser.new_page(viewport={'width':1280,'height':900})
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.route('https://quisqueya.test/**',serve_local)
        page.goto('https://quisqueya.test/',wait_until='networkidle',timeout=15000)
        page.get_by_role('heading',name='Centro de mando').wait_for(timeout=5000)
        page.locator('[data-act="nav"][data-id="lab"]').click()
        page.get_by_role('heading',name='Laboratorio de partidos').wait_for()
        page.get_by_role('button',name='Iniciar partido').click()
        page.get_by_role('button',name='Sencillo',exact=True).click()
        page.get_by_role('button',name='Jonrón',exact=True).click()
        score=page.locator('.lab-result .lab-runs').all_inner_texts()
        assert score==['2','0'], f'Puntuación: {score}'
        page.get_by_role('button',name='Guardar laboratorio').click()
        page.reload(wait_until='networkidle')
        page.locator('[data-act="nav"][data-id="lab"]').click()
        score=page.locator('.lab-result .lab-runs').all_inner_texts()
        assert score==['2','0'], f'Guardado: {score}'
        page.get_by_role('button',name='Pausar',exact=True).click()
        assert page.get_by_role('button',name='Sencillo',exact=True).is_disabled()
        page.get_by_role('button',name='Reanudar').click()
        assert page.get_by_role('button',name='Sencillo',exact=True).is_enabled()
        page.get_by_role('button',name='Cambiar pitcher de prueba').click()
        page.screenshot(path=str(ROOT/'RESULTADO_LAB_B21.png'),full_page=True)
        # Probar interfaz móvil y navegación a carreras sin cambios.
        page.set_viewport_size({'width':390,'height':844})
        page.locator('[data-act="nav"][data-id="saves"]').click()
        page.get_by_role('heading',name='Mis carreras').wait_for()
        assert page.locator('html').evaluate('(el)=>el.scrollWidth<=window.innerWidth+3'), 'Desbordamiento horizontal general en móvil'
        assert not errors, f'Errores JavaScript: {errors}'
        print('BROWSER_B21_OK: navegación, entradas de prueba, puntuación, persistencia IndexedDB, pausa, sustitución y móvil sin JS errors')
        browser.close()
finally:
    pass
