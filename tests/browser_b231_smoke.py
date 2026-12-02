"""Auditoría visual B2.3.1 — ejecutar SOLO donde Chromium permita navegar.
No se presume éxito si la política del entorno bloquea la página.
"""
from pathlib import Path
from urllib.parse import urlparse, unquote
import mimetypes, os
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
    page.locator('[data-act="lab-start"]').click()
    count=page.locator('.statline').filter(has_text='Lanzamientos del pitcher actual')
    assert count.get_by_text('0',exact=True).is_visible()
    page.locator('[data-act="lab-pitch"][data-id="BALL"]').click()
    assert count.get_by_text('1',exact=True).is_visible()
    page.locator('[data-act="lab-reliever"]').click()
    assert count.get_by_text('0',exact=True).is_visible(), 'El relevo debe comenzar en cero'
    page.locator('[data-act="lab-play"][data-id="TRIPLE"]').click()
    assert count.get_by_text('1',exact=True).is_visible()
    assert page.locator('[data-act="lab-runner"][data-id="CAUGHT_STEALING_HOME"]').is_enabled()
    assert page.locator('[data-act="lab-runner"][data-id="ATTEMPT_STEAL_HOME"]').is_enabled()
    page.locator('[data-act="lab-runner"][data-id="CAUGHT_STEALING_HOME"]').click()
    assert page.locator('.lab-base-third').get_attribute('class').find('occupied')<0
    assert count.get_by_text('1',exact=True).is_visible(), 'Out en home no añade lanzamiento'
    page.locator('[data-act="lab-save"]').click()
    page.reload(wait_until='networkidle')
    page.locator('[data-act="nav"][data-id="lab"]').click()
    assert count.get_by_text('1',exact=True).is_visible(), 'El guardado mantiene conteo por pitcher'
    page.set_viewport_size({'width':390,'height':844})
    assert page.evaluate('document.documentElement.scrollWidth<=window.innerWidth+3'),'Desbordamiento móvil'
    assert not errors,errors
    print('BROWSER_B231_OK: pitcher actual, relevo, out en home, guardado, mobile')
    browser.close()
