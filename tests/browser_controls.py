"""Use the solar atlas's public controls in its browser acceptance tests."""
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit


def interior_view_url(url):
    parsed = urlsplit(url)
    query = dict(parse_qsl(parsed.query))
    query.pop('body', None)
    query['region'] = 'inner'
    return urlunsplit(parsed._replace(query=urlencode(query)))


def choose_body(page, name, touch=False):
    if touch:
        page.locator('#catalog-open').tap()
    else:
        page.keyboard.press('/')
    page.locator('#catalog-search').fill(name)
    entry = page.locator(f'.catalog-object[data-body="{name}"]')
    entry.tap() if touch else entry.click()
    assert page.locator('#body-picker').input_value() == name
    assert not page.locator('#catalog-dialog').is_visible()


def blank_area(page):
    """Find a visible patch of canvas without a celestial mesh under the pointer."""
    page.wait_for_function("import('/solar-system/js/state.js').then(({STATE}) => !STATE.isFlying)")
    return page.evaluate("""async () => {
        const { STATE: scene } = await import('/solar-system/js/state.js');
        const { Raycaster, Vector2 } = await import('three');
        const bodies = [...scene.planets, scene.moon, ...scene.minorWorlds, ...scene.satellites];
        const surfaces = [scene.sunMesh, ...bodies.filter(b => b.pivot.visible).map(b => b.mesh)];
        const ray = new Raycaster();
        const point = new Vector2();
        const canvas = scene.renderer.domElement;
        const rect = canvas.getBoundingClientRect();
        function isEmpty(x, y) {
            if (document.elementFromPoint(x, y) !== canvas) return false;
            point.set(((x - rect.left) / rect.width) * 2 - 1, 1 - ((y - rect.top) / rect.height) * 2);
            ray.setFromCamera(point, scene.camera);
            return ray.intersectObjects(surfaces, false).length === 0;
        }
        for (let y = 120; y < innerHeight - 110; y += 18) {
            for (let x = 12; x < innerWidth - 70; x += 26) {
                if (isEmpty(x,y) && isEmpty(x+12,y+6) && isEmpty(x+48,y)) return [x,y];
            }
        }
        throw new Error('Could not find an empty patch of sky');
    }""")
