"""Verify linked observations and the visible Moon, camera, clock and local-system state."""
import sys
from playwright.sync_api import sync_playwright

base = sys.argv[1].split('?')[0]
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='chrome', args=['--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport={'width': 390, 'height': 844}, timezone_id='Asia/Shanghai')
    failures = []
    page.on('pageerror', lambda error: failures.append(str(error)))
    page.on('console', lambda msg: failures.append(msg.text) if 'Shader Error' in msg.text else None)
    def open_scene(query):
        page.goto(base + '?' + query, wait_until='domcontentloaded')
        page.wait_for_function("document.querySelector('#loading').hidden")
        page.evaluate("async () => { window.s = (await import('/solar-system/js/state.js')).STATE }")

    open_scene('event=eclipse')
    assert page.evaluate("s.paused && s.observeFromParent && s.moon.data.eclipse==='月全食' && s.moon.data.illuminated>.99")
    page.set_viewport_size({'width':844,'height':390})
    page.wait_for_function('s.camera.aspect>2 && s.observeFromParent')
    page.locator('#body-info-toggle').click()
    assert page.locator('#eclipse-state').inner_text() == '月全食'
    page.locator('#planet-info .system-link').click()
    assert page.evaluate("s.region==='earth' && s.moon.orbit.visible && !s.trackTarget")
    for event, name in [('quarter','Moon'),('shadow','Jupiter')]:
        page.locator('#examples-open').click()
        page.locator(f'[data-observation="{event}"]').click()
        assert page.locator('#body-picker').input_value() == name
    assert '两个暗点' in page.locator('#observation-note').inner_text()
    assert page.evaluate("s.simTime===Date.UTC(2026,11,26,1,10) && s.paused")
    page.locator('#time-direction').click()
    before = page.evaluate('s.simTime')
    page.locator('#pause-btn').click()
    page.wait_for_function('before => s.simTime < before - 10000', arg=before)
    page.locator('#pause-btn').click()
    url = page.evaluate("import('/solar-system/js/navigation.js').then(({observationLink})=>observationLink(s))")
    position = page.evaluate('s.camera.position.toArray()')
    stamp = page.evaluate('Math.round(s.simTime)')
    open_scene(url.split('?',1)[1])
    assert page.evaluate('s.paused && s.timeDirection===-1 && s.simTime===%d' % stamp)
    assert max(abs(a-b) for a,b in zip(position,page.evaluate('s.camera.position.toArray()'))) < .002
    assert not failures, failures
    print('PASS lunar eclipse, phase example, system navigation, shadow example, rotation, reverse and shared camera')
    browser.close()
