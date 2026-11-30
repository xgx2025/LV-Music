"""Verify the released Three.js scene using the production player and local media."""
from base64 import b64decode
from functools import partial
from http.server import ThreadingHTTPServer
from io import BytesIO
import json
import re
from threading import Thread

from PIL import Image, ImageChops
from playwright.sync_api import expect, sync_playwright

from rain_window_browser import DIST, ROOT, SONG, USER, LYRICS, Frontend, mock_api, measure_lyrics


OUT = ROOT / 'frontend/test-results/night-train'


def record(page):
    session = page.context.new_cdp_session(page)
    frames, times = [], []

    def receive(event):
        session.send('Page.screencastFrameAck', {'sessionId': event['sessionId']})
        timestamp = event['metadata']['timestamp']
        if times and timestamp - times[-1] < .09:
            return
        frame = Image.open(BytesIO(b64decode(event['data']))).convert('RGB')
        frames.append(frame)
        times.append(timestamp)

    session.on('Page.screencastFrame', receive)
    try:
        session.send('Page.startScreencast', {'format': 'jpeg', 'quality': 82, 'maxWidth': 880, 'maxHeight': 550})
        page.wait_for_timeout(12000)
        session.send('Page.stopScreencast')
        page.wait_for_timeout(150)
    finally:
        session.remove_listener('Page.screencastFrame', receive)
        session.detach()
    assert len(frames) >= 3
    durations = [round((b-a)*1000) for a, b in zip(times, times[1:])]
    frames[0].save(OUT / 'playing.webp', save_all=True, append_images=frames[1:],
                   duration=durations+[durations[-1]], loop=0, quality=76)


def exercise(browser, port, cover):
    page = browser.new_page(viewport={'width': 1440, 'height': 900}, color_scheme='dark')
    page.set_default_timeout(10000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    def api(route):
        if route.request.url.endswith('/lyrics'):
            text = LYRICS.replace('列车停在晚风里', '列车穿过暮色里的小镇，远处亮着灯的窗户也慢慢消失在山脚')
            return route.fulfill(json=dict(code=0, data=dict(lyric=text), message=''))
        return mock_api(route, [cover])
    page.route('**/api/v1/**', api)
    queue = [SONG, {**SONG, 'songId': 'second', 'providerSongId': 'second', 'songName': '第二站'}]
    page.add_init_script('''
      window.audios = [];
      window.Audio = class extends Audio {constructor(){super(); audios.push(this)}};
      const draw = WebGL2RenderingContext.prototype.drawElementsInstanced;
      WebGL2RenderingContext.prototype.drawElementsInstanced = function (...args) {
        this.canvas.draws = (this.canvas.draws || 0) + 1;
        return draw.apply(this, args);
      };
      localStorage.setItem('lvdong.vue.player.v1:1:queue', JSON.stringify(%s));
      localStorage.setItem('lvdong.vue.player.v1:1:playback', JSON.stringify({currentKey:'qq:fixture',position:80}));
      sessionStorage.setItem('lvdong.vue.session', JSON.stringify({user:%s,accessToken:'fixture',refreshToken:'fixture'}));
    ''' % (json.dumps(queue), json.dumps(USER)))
    page.goto(f'http://127.0.0.1:{port}')
    button = lambda name: page.get_by_role('button', name=name, exact=True)

    def settings(tab):
        button('播放器设置').click()
        page.get_by_role('tab', name=tab, exact=True).click()

    def choose(name):
        settings('播放氛围')
        page.get_by_role('button', name=re.compile('切换场景')).click()
        page.locator('.scene-choice').get_by_text(name, exact=True).click()
        button('关闭播放器设置').click()

    button('展开播放器').click()
    choose('夜行列车 · 靠窗座')
    layer = page.locator('[data-effect="night-carriage"]')
    canvas = layer.locator('canvas')
    expect(canvas).to_be_visible()
    slider = page.get_by_role('slider', name='播放进度')
    button('播放').click()
    page.wait_for_function('audios[0].currentTime > 80.2')
    if cover == '#121212':
        sample = canvas.evaluate('''async c => {
          let times = [];
          const clear = WebGL2RenderingContext.prototype.clear;
          WebGL2RenderingContext.prototype.clear = function(...args) {
            if (this.canvas === c) times.push(performance.now());
            return clear.apply(this, args);
          };
          try { await new Promise(done => setTimeout(done, 2200)); }
          finally { WebGL2RenderingContext.prototype.clear = clear; }
          return 1000 * (times.length - 1) / (times.at(-1) - times[0]);
        }''')
        print('Edge software WebGL render fps', sample, flush=True)
        record(page)
    button('暂停').click()
    slider.fill('80')
    page.wait_for_timeout(250)
    before = canvas.evaluate('c=>c.draws')
    window = dict(x=75, y=430, width=120, height=96)
    paused_scene = page.screenshot(clip=window)
    page.wait_for_timeout(350)
    assert canvas.evaluate('c=>c.draws') == before
    slider.fill('88')
    assert canvas.evaluate('c=>c.draws') > before
    assert page.screenshot(clip=window) != paused_scene
    slider.fill('80')
    page.wait_for_timeout(300)
    expected = Image.open(BytesIO(paused_scene)).convert('RGB')
    returned = Image.open(BytesIO(page.screenshot(clip=window))).convert('RGB')
    difference = ImageChops.difference(expected, returned)
    # Capturing the same stopped GL surface may round a composited channel by one.
    assert max(high for _, high in difference.getextrema()) <= 1, difference.getextrema()
    settings('播放氛围')
    switch = page.get_by_role('switch', name='窗外行进')
    switch.uncheck()
    page.get_by_role('slider', name='经过灯光').fill('0.3')
    button('关闭播放器设置').click()
    button('播放').click()
    page.wait_for_timeout(400)
    held = canvas.evaluate('c=>c.draws')
    page.wait_for_timeout(360)
    assert canvas.evaluate('c=>c.draws') == held
    button('暂停').click()
    settings('播放氛围')
    switch.check()
    page.get_by_role('slider', name='经过灯光').fill('0.7')
    button('关闭播放器设置').click()
    slider.fill('80')
    button('收起播放器').click()
    expect(canvas).to_have_count(0)
    button('展开播放器').click()
    expect(canvas).to_be_visible()
    assert slider.input_value() == '80'
    ratios = {}
    for theme in ['暗色', '亮色']:
        page.set_viewport_size({'width':1440,'height':900})
        settings('外观')
        page.get_by_role('radio', name=theme).check()
        button('关闭播放器设置').click()
        page.wait_for_timeout(700)
        ratios['desktop'+theme] = measure_lyrics(page)
        if theme == '暗色' and cover == '#121212':
            page.screenshot(path=OUT/'desktop.png')
            button('播放队列').click()
            ratios['queue'] = measure_lyrics(page)
            button('播放队列').click()
        page.set_viewport_size({'width':390,'height':844})
        button('封面').click()
        page.wait_for_timeout(500)
        if theme == '暗色' and cover == '#121212':
            page.screenshot(path=OUT/'mobile-cover.png')
        button('歌词').click()
        page.wait_for_timeout(450)
        ratios['mobile'+theme] = measure_lyrics(page)
        if theme == '暗色' and cover == '#121212':
            page.screenshot(path=OUT/'mobile-lyrics.png')
        page.emulate_media(reduced_motion='reduce')
        expect(layer.locator('img')).to_be_visible()
        ratios['static'+theme] = measure_lyrics(page)
        page.emulate_media(reduced_motion='no-preference')
        expect(canvas).to_be_visible()
    print('lyric contrast', cover, ratios, flush=True)
    assert min(ratios.values()) >= 4.5
    page.set_viewport_size({'width':1440,'height':900})
    button('下一首').click()
    expect(page.locator('.album-caption h1')).to_have_text('第二站')
    button('下一首').click()
    expect(page.locator('.album-caption h1')).to_have_text(SONG['songName'])
    canvas.evaluate("c=>c.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()")
    expect(layer.locator('img')).to_be_visible()
    choose('春樱渡水')
    expect(layer).to_have_count(0)
    assert page.evaluate('audios.length === 1')
    assert not errors, errors
    page.close()


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    with ThreadingHTTPServer(('127.0.0.1',0), partial(Frontend,static=DIST/'player-effects')) as server, sync_playwright() as p:
        Thread(target=server.serve_forever,daemon=True).start()
        browser = p.chromium.launch(channel='msedge',args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        try:
            for cover in ['#121212', '#ffffff', '#ff0030']:
                exercise(browser, server.server_port, cover)
        finally:
            browser.close()
            server.shutdown()
