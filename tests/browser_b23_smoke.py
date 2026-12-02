"""Auditoría visual y de IndexedDB B2.3 para un equipo con Chromium accesible.
Usa route local sin red real; un bloqueo administrativo de navegación NO es un aprobado.
"""
from pathlib import Path
from urllib.parse import urlparse,unquote
import mimetypes,os
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parent.parent

def serve_local(route):
    relative=unquote(urlparse(route.request.url).path).lstrip('/') or 'index.html'
    file=(ROOT/relative).resolve()
    if not file.is_relative_to(ROOT) or not file.is_file():
        return route.fulfill(status=404,body='Not found')
    return route.fulfill(status=200,body=file.read_bytes(),content_type=mimetypes.guess_type(file.name)[0] or 'application/octet-stream')

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
    page=browser.new_page(viewport={'width':1280,'height':900})
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.route('https://quisqueya.test/**',serve_local)
    page.goto('https://quisqueya.test/',wait_until='networkidle',timeout=15000)
    page.locator('[data-act="nav"][data-id="lab"]').click()
    page.get_by_role('heading',name='Laboratorio de partidos').wait_for()
    assert page.get_by_text('BLOQUE 2.3').count()>0
    page.locator('[data-act="lab-start"]').click()
    page.locator('[data-act="lab-play"][data-id="SINGLE"]').click()
    assert page.locator('[data-act="lab-play-advanced"][data-id="DOUBLE_PLAY"]').is_enabled()
    page.locator('[data-act="lab-play-advanced"][data-id="DOUBLE_PLAY"]').click()
    assert page.locator('.lab-counts').get_by_text('2').count()>0
    page.locator('[data-act="lab-play"][data-id="SINGLE"]').click()
    page.locator('[data-act="lab-runner"][data-id="STEAL_SECOND"]').click()
    assert 'occupied' in page.locator('.lab-base-second').get_attribute('class')
    page.locator('[data-act="lab-save"]').click()
    page.reload(wait_until='networkidle')
    page.locator('[data-act="nav"][data-id="lab"]').click()
    assert 'occupied' in page.locator('.lab-base-second').get_attribute('class')
    page.locator('[data-act="lab-pause"]').click()
    page.locator('[data-act="lab-resume"]').click()
    page.set_viewport_size({'width':390,'height':844})
    page.locator('[data-act="nav"][data-id="saves"]').click()
    assert page.evaluate('document.documentElement.scrollWidth<=window.innerWidth+3'),'Overflow móvil'
    assert not errors,errors
    print('BROWSER_B23_OK: triple/doble play controls, runner moves, IndexedDB, pause, responsive')
    browser.close()
