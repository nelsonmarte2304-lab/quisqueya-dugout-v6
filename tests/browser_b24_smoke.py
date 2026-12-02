"""Prueba manual opcional B2.4 con Playwright; no falsear aprobación si Chromium está bloqueado."""
from pathlib import Path
from urllib.parse import urlparse, unquote
import mimetypes, os
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parent.parent

def serve_local(route):
    name=unquote(urlparse(route.request.url).path).lstrip('/') or 'index.html'
    p=(ROOT/name).resolve()
    if not p.is_relative_to(ROOT) or not p.is_file():
        return route.fulfill(status=404,body='Not found')
    return route.fulfill(status=200,body=p.read_bytes(),content_type=mimetypes.guess_type(p.name)[0] or 'application/octet-stream')
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
    page=browser.new_page(viewport={'width':1280,'height':900})
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.route('https://quisqueya.test/**',serve_local)
    page.goto('https://quisqueya.test/',wait_until='networkidle',timeout=15000)
    page.locator('[data-act="nav"][data-id="lab"]').click()
    page.get_by_role('heading',name='Box score B2.4 · laboratorio · B2.5.16').wait_for()
    page.locator('[data-act="lab-new-short"]').click()
    page.locator('[data-act="lab-start"]').click()
    page.locator('[data-act="lab-play"][data-id="TRIPLE"]').click()
    page.locator('[data-act="lab-play-advanced"][data-id="SAC_FLY"]').click()
    assert page.locator('.lab-box-totals').get_by_text('C 1 · H 1 · E 0').count()==1
    for i in range(5):
        page.locator('[data-act="lab-play"][data-id="OUT"]').click()
    assert page.locator('[data-act="lab-consolidate"]').is_enabled()
    page.locator('[data-act="lab-consolidate"]').click()
    page.get_by_text('Partidos finalizados consolidados: 1').wait_for()
    page.locator('[data-act="lab-save"]').click()
    page.reload(wait_until='networkidle')
    page.locator('[data-act="nav"][data-id="lab"]').click()
    assert page.get_by_text('Partidos finalizados consolidados: 1').count()==1
    page.set_viewport_size({'width':390,'height':844})
    assert page.evaluate('document.documentElement.scrollWidth<=window.innerWidth+3')
    assert not errors,errors
    print('BROWSER_B24_OK')
    browser.close()
