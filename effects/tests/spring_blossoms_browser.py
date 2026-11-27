"""Exercise blossom playback, responsive crops and readable lyrics on the production player."""
import argparse
from base64 import b64decode
from functools import partial
from http.server import ThreadingHTTPServer
from io import BytesIO
import json
import re
from threading import Thread

from PIL import Image, ImageChops
from playwright.sync_api import expect, sync_playwright

from rain_window_browser import DIST, ROOT, SONG, USER, Frontend, measure_lyrics, mock_api


def capture_detail(page, out, subject):
    # Use compositor timestamps so playback speed is preserved even on software GL.
    crops = {'landing': (20, 496, 268, 722), 'canopy': (4, 54, 262, 382)}
    session = page.context.new_cdp_session(page)
    samples = []
    def receive(event):
        session.send('Page.screencastFrameAck', {'sessionId': event['sessionId']})
        samples.append((event['metadata']['timestamp'], event['data']))

    session.on('Page.screencastFrame', receive)
    # The six-second window includes descent, contact (1:29.52), then the spreading wake.
    page.get_by_role('slider', name='播放进度').fill('87')
    page.get_by_role('button', name='播放', exact=True).click()
    page.wait_for_function('!audios[0].paused')
    try:
        session.send('Page.startScreencast', {'format': 'jpeg', 'quality': 90, 'everyNthFrame': 1})
        page.wait_for_timeout(6000)
        session.send('Page.stopScreencast')
    finally:
        session.detach()
        page.get_by_role('button', name='暂停', exact=True).click()
        page.get_by_role('slider', name='播放进度').fill('80')
    assert len(samples) > 2, '未采集到连续播放画面'
    frames, times = [], []
    for stamp, data in samples:
        if times and stamp - times[-1] < 1 / 25:
            continue
        frame = Image.open(BytesIO(b64decode(data))).convert('RGB')
        if subject in crops:
            frame = frame.crop(crops[subject])
        else:
            frame.thumbnail((960, 600), Image.Resampling.LANCZOS)
        frames.append(frame)
        times.append(stamp)
    durations = [round(1000 * (b - a)) for a, b in zip(times, times[1:])]
    durations.append(durations[-1])
    frames[0].save(out / f'{subject}.webp', save_all=True, append_images=frames[1:],
                   duration=durations, loop=0, quality=83, method=3)


def exercise(browser, preview=False):
    out = ROOT / 'frontend/test-results/spring-blossoms'
    out.mkdir(parents=True, exist_ok=True)
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(Frontend, static=DIST / 'player-effects')) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            for cover, color in [('black', '#121212'), ('white', '#ffffff'), ('red', '#ff0030')]:
                page = browser.new_page(viewport=dict(width=1440, height=900), color_scheme='dark')
                page.route('**/api/v1/**', lambda route: mock_api(route, [color]))
                page.add_init_script('''
                  const draw = WebGL2RenderingContext.prototype.drawArrays;
                  WebGL2RenderingContext.prototype.drawArrays = function (...args) {
                    this.canvas.testFrames = (this.canvas.testFrames ?? 0) + 1;
                    return draw.apply(this, args);
                  };
                  const NativeAudio = Audio;
                  window.audios = [];
                  window.Audio = class extends NativeAudio { constructor() { super(); audios.push(this); } };
                  localStorage.setItem('lvdong.vue.player.v1:1:queue', JSON.stringify(%s));
                  localStorage.setItem('lvdong.vue.player.v1:1:playback', JSON.stringify({currentKey:'qq:fixture',position:80}));
                  sessionStorage.setItem('lvdong.vue.session', JSON.stringify({user:%s,accessToken:'fixture',refreshToken:'fixture'}));
                ''' % (json.dumps([SONG]), json.dumps(USER)))
                page.goto(f'http://127.0.0.1:{server.server_port}')
                page.get_by_role('button', name='展开播放器', exact=True).click()
                button = lambda name: page.get_by_role('button', name=name, exact=True)

                def settings(tab):
                    button('播放器设置').click()
                    page.get_by_role('tab', name=tab, exact=True).click()

                settings('播放氛围')
                page.get_by_role('button', name=re.compile('切换场景')).click()
                page.locator('.scene-choice').get_by_text('春樱渡水', exact=True).click()
                lake = page.locator('[data-effect="spring-lake"] canvas')
                petals = page.locator('[data-effect="petal-ripple"] svg').first
                expect(lake).to_be_visible()
                expect(petals).to_be_visible()
                button('关闭播放器设置').click()
                button('播放').click()
                page.wait_for_function('audios.length === 1 && !audios[0].paused && audios[0].currentTime > 80.2')
                assert not petals.evaluate('el => el.animationsPaused()')
                page.wait_for_function("""document.querySelector('[data-effect="spring-lake"] canvas').testFrames > 3""")
                if cover == 'black':
                    water = dict(x=75, y=690, width=240, height=64)
                    first = Image.open(BytesIO(page.screenshot(clip=water))).convert('L')
                    page.wait_for_timeout(680)
                    second = Image.open(BytesIO(page.screenshot(clip=water))).convert('L')
                    histogram = ImageChops.difference(first, second).histogram()
                    changed = sum(histogram[8:]) / sum(histogram)
                    print(f'water change >= 8 levels: {changed:.1%}', flush=True)
                    assert changed > .18
                button('暂停').click()
                expect(page.locator('.listening-player')).not_to_have_class(re.compile(r'\bis-playing\b'))
                assert petals.evaluate('el => el.animationsPaused()')
                page.wait_for_timeout(200)
                paused_frames = lake.evaluate('el => el.testFrames')
                page.wait_for_timeout(320)
                assert lake.evaluate('el => el.testFrames') == paused_frames
                if cover == 'black':
                    page.get_by_role('slider', name='播放进度').fill('88')
                    expect(page.locator('.listening-timeline span').first).to_have_text('1:28')
                    assert lake.evaluate('el => el.testFrames') > paused_frames
                    page.get_by_role('slider', name='播放进度').fill('80')
                    # The second petal responds on wave arrival and settles again.
                    offsets = petals.evaluate('''svg => [6.6, 7.24, 9.3].map(t => {
                        svg.setCurrentTime(t);
                        return svg.querySelector('#floating-neighbor > g')
                            .transform.animVal.getItem(0).matrix.f;
                    })''')
                    assert abs(offsets[0]) < .01 and offsets[1] < -1 and abs(offsets[2]) < .01, offsets
                ratios = {}
                for size, width, height in [('desktop', 1440, 900), ('mobile', 390, 844)]:
                    page.set_viewport_size(dict(width=width, height=height))
                    if size == 'mobile':
                        button('歌词').click()
                    if cover == 'black':
                        # Each depth has visible, descending petals on both sides of the viewport.
                        for depth in ('distant', 'middle', 'close'):
                            sides = petals.evaluate('''(svg, depth) => {
                                const layers = [...svg.querySelectorAll('[data-depth="' + depth + '"]')];
                                const sample = t => {
                                    svg.setCurrentTime(t);
                                    return layers.map(el => ({
                                        x: (el.getBoundingClientRect().x + el.getBoundingClientRect().width / 2) / innerWidth,
                                        y: el.getBoundingClientRect().y / innerHeight,
                                        alpha: Number(getComputedStyle(el).opacity)
                                    }));
                                };
                                const before = sample(80), after = sample(81);
                                return after.flatMap(({x,y,alpha}, i) =>
                                    alpha > .1 && x > 0 && x < 1 && y < 1 && y > before[i].y
                                       ? [x < .5 ? 'left' : 'right'] : []);
                            }''', depth)
                            assert set(sides) == {'left', 'right'}, (size, depth, sides)
                    for theme in ['暗色', '亮色']:
                        settings('外观')
                        page.get_by_role('radio', name=theme).check()
                        button('关闭播放器设置').click()
                        # Sample a settled theme, after the settings scrim and palette transition.
                        page.locator('.listening-player').evaluate('''el => Promise.allSettled(
                            el.getAnimations({subtree:true}).filter(a =>
                              a.effect.getComputedTiming().endTime < 2000).map(a => a.finished)
                        )''')
                        for motion in ['no-preference', 'reduce']:
                            page.emulate_media(reduced_motion=motion)
                            if motion == 'reduce':
                                expect(page.locator('[data-effect="petal-ripple"] > img')).to_be_visible()
                                expect(page.locator('[data-effect="spring-lake"] > img')).to_be_visible()
                            else:
                                expect(petals).to_be_visible()
                            ratios[f'{size}/{theme}/{motion}'] = measure_lyrics(page)
                            if cover == 'black' and motion == 'no-preference':
                                page.screenshot(path=out / f'{size}-{"light" if theme == "亮色" else "dark"}.png')
                                if preview and size == 'desktop' and theme == '亮色':
                                    capture_detail(page, out, preview)
                    page.emulate_media(reduced_motion='no-preference')
                assert page.evaluate('audios.length === 1 && audios[0].paused && audios[0].currentTime >= 80')
                print(cover, ratios, flush=True)
                assert min(ratios.values()) >= 4.5, ratios
                if cover == 'black':
                    lake.evaluate("c => c.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()")
                    expect(page.locator('[data-effect="spring-lake"] > img')).to_be_visible()
                page.close()
        finally:
            server.shutdown()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--preview', nargs='?', choices=['landing', 'canopy', 'drift'], const='landing',
                        help='保存落瓣触水、树冠特写或全景落花动画')
    args = parser.parse_args()
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel='msedge', headless=True, args=[
            '--enable-webgl', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
        ])
        try:
            exercise(browser, args.preview)
        finally:
            browser.close()
