"""Run against the demo using Playwright + Chrome; requests are faulted only in this context."""
import sys
from pathlib import Path
from browser_controls import blank_area, choose_body, interior_view_url
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(channel='chrome', args=['--enable-unsafe-swiftshader'])
    context = browser.new_context(viewport={'width': 440, 'height': 800}, timezone_id='America/New_York',
                                  has_touch=True, is_mobile=True)
    page = context.new_page()
    page.set_default_timeout(30000)
    errors = []
    page.on('pageerror', lambda err: errors.append(str(err)))
    page.on('console', lambda msg: errors.append(msg.text) if 'shader error' in msg.text.lower() else None)
    page.route('**/lib/astronomy-2.1.19.js', lambda route: route.abort(), times=1)
    for tier in ['preview', 'detail']:
        page.route(f'**/textures/{tier}/Moon.webp*', lambda route: route.abort(), times=1)
    page.goto(interior_view_url(sys.argv[1]), wait_until='domcontentloaded')
    page.wait_for_function("document.querySelector('#loading-message').textContent.includes('程序未能加载')")
    page.locator('#retry-load').click()
    page.wait_for_function("document.querySelector('#texture-status').textContent.includes('基础颜色')")
    choose_body(page, 'Moon', touch=True)
    page.wait_for_function("""import('/solar-system/js/state.js').then(({STATE}) =>
        STATE.moon.surface.retryAfter > 0 && !STATE.moon.mesh.material.map)""")
    assert '基础颜色' in page.locator('#texture-status').inner_text()
    page.locator('#retry-textures').click()
    page.wait_for_function("""import('/solar-system/js/state.js').then(({STATE}) => {
      const s = STATE.moon.surface; return s.preview && s.detail && s.mesh.material.map === s.detail;
    })""")
    session = context.new_cdp_session(page)
    def touch(kind, points):
        session.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [
            {'x': x, 'y': y, 'id': i} for i,x,y in points]})
    x, y = blank_area(page)
    touch('touchStart', [(1,x,y)])
    touch('touchMove', [(1,x+12,y+6)])
    touch('touchStart', [(1,x+12,y+6),(2,x+48,y)])
    touch('touchEnd', [(1,x+12,y+6)])
    touch('touchEnd', [])
    assert page.locator('#body-picker').input_value() == 'Moon'
    page.touchscreen.tap(*blank_area(page))
    assert page.locator('#info-panel').is_hidden()
    result = page.evaluate(Path(__file__).with_name('scene-checks.js').read_text())
    print(result, flush=True)
    assert not errors, errors
    browser.close()
