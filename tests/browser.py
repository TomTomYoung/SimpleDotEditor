"""Requires Python Playwright and its Chromium browser. Run from any directory."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright
import json
import os

root = Path(__file__).resolve().parents[1]
server = ThreadingHTTPServer(('127.0.0.1', 0), partial(SimpleHTTPRequestHandler, directory=str(root)))
Thread(target=server.serve_forever, daemon=True).start()
url = f'http://127.0.0.1:{server.server_port}/?sample=cat'
source = json.loads((root / 'samples/cat.json').read_text())


def exercise(page):
    page.goto(url)
    page.wait_for_function('active.art.w===22')
    page.click('#save')
    with page.expect_download() as result:
        page.click('#png')
    # Load the actual download into the browser. Check all 8x8 cells, including alpha.
    encoded = result.value.path().read_bytes()
    page.evaluate("""async ([bytes, sample]) => {
        const img = await createImageBitmap(new Blob([new Uint8Array(bytes)]));
        if (img.width !== 176 || img.height !== 144) throw Error('Unexpected PNG size');
        const canvas = new OffscreenCanvas(img.width, img.height);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        const data = ctx.getImageData(0, 0, img.width, img.height).data;
        for (let y=0; y<img.height; y++) for (let x=0; x<img.width; x++) {
            const pixel = sample.gridData[y>>3][x>>3];
            const k = 4*(x + img.width*y);
            if (data[k+3] !== pixel.a || (pixel.a && (data[k] !== pixel.r ||
                data[k+1] !== pixel.g || data[k+2] !== pixel.b))) throw Error('PNG mismatch');
        }
    }""", [list(encoded), source])
    with page.expect_download() as result:
        page.click('#json')
    assert json.loads(result.value.path().read_text()) == source
    page.keyboard.press('Escape')
    page.click('[data-tool=erase]')
    page.tap('#art', position={'x': int(page.evaluate('unit*2.5')), 'y': 4})
    assert page.evaluate('active.art.pixels[2]') == 0
    page.click('#undo')
    assert page.evaluate('active.art.pixels[2]&255') == 255
    page.click('#redo')
    assert page.evaluate('active.art.pixels[2]') == 0
    page.click('#wipe')
    page.click('[data-tool=pen]')
    page.check('#mirror')
    page.locator('#art').scroll_into_view_if_needed()
    bounds = page.locator('#art').bounding_box()
    x, y = bounds['x']+3, bounds['y']+3
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x, y+bounds['height']-6)
    page.mouse.up()
    assert page.evaluate('active.art.pixels.filter(x=>x).length') == 36
    page.reload()
    assert page.evaluate('active.art.pixels.filter(x=>x).length') == 36
    page.click('#open')
    page.set_input_files('#file', root / 'samples/blink.json')
    page.wait_for_function('tabs.length===3')
    assert page.evaluate('Bitmap.encode(active.art)') == json.loads((root / 'samples/blink.json').read_text())


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    errors = []
    for width in (320, 375, 780, 1280):
        page = browser.new_page(viewport={'width':width,'height':800}, has_touch=True, is_mobile=width<760)
        page.set_default_timeout(5000)
        page.on('pageerror', lambda e: errors.append(str(e)))
        exercise(page)
        assert page.evaluate('document.documentElement.scrollWidth') == width
        assert not errors, errors
        print('Editor and downloads OK', width)
        page.close()
    browser.close()
server.shutdown()
