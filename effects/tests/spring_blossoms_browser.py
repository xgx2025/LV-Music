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


def capture_detail(page, canopy, petals, out, subject):
    # Sample both paused timelines at the same media position and device scale.
    if subject == 'canopy':
        crop, start = dict(x=4, y=54, width=258, height=328), .75
    else:
        crop, start = dict(x=20, y=496, width=248, height=226), 2.25
    frames = []
    display = page.context.new_cdp_session(page)
    try:
        for index in range(160):
            phase = start + index / 20
            for layer in (canopy, petals):
                layer.evaluate('(el, phase) => el.setCurrentTime(phase)', phase)
            capture = display.send('Page.captureScreenshot', {
                'format': 'png', 'clip': {**crop, 'scale': 2},
            })
            frames.append(Image.open(BytesIO(b64decode(capture['data']))).convert('RGB'))
    finally:
        display.detach()
    assert frames[0].size == (2 * crop['width'], 2 * crop['height'])
    frames[0].save(out / f'{subject}.webp', save_all=True, append_images=frames[1:], duration=50,
                   loop=0, quality=90, method=3)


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
                canopy = page.locator('[data-effect="spring-lake"] svg').first
                petals = page.locator('[data-effect="petal-ripple"] svg').first
                expect(canopy).to_be_visible()
                expect(petals).to_be_visible()
                button('关闭播放器设置').click()
                button('播放').click()
                page.wait_for_function('audios.length === 1 && !audios[0].paused && audios[0].currentTime > 80.2')
                assert not petals.evaluate('el => el.animationsPaused()')
                assert not canopy.evaluate('el => el.animationsPaused()')
                button('暂停').click()
                expect(page.locator('.listening-player')).not_to_have_class(re.compile(r'\bis-playing\b'))
                assert petals.evaluate('el => el.animationsPaused()')
                assert canopy.evaluate('el => el.animationsPaused()')
                if cover == 'black':
                    # Stem rotation lags the gust on the back branch; its face also turns away.
                    rest, gust = canopy.evaluate('''svg => [0, 6].map(t => {
                        svg.setCurrentTime(t);
                        const matrix = selector => svg.querySelector(selector).transform.animVal.getItem(0).matrix;
                        return { width: matrix('#pendant > g > g').a, stem: matrix('#pendant > g').b,
                                 limb: matrix('#timber').b };
                    })''')
                    assert rest['width'] - gust['width'] > .08
                    assert abs(gust['stem'] - rest['stem']) > 4 * abs(gust['limb'] - rest['limb'])
                    # The second petal responds on wave arrival and settles again.
                    offsets = petals.evaluate('''svg => [6.6, 7.24, 9.3].map(t => {
                        svg.setCurrentTime(t);
                        return svg.querySelector('#floating-neighbor > g')
                            .transform.animVal.getItem(0).matrix.f;
                    })''')
                    assert abs(offsets[0]) < .01 and offsets[1] < -1 and abs(offsets[2]) < .01, offsets
                    # Advance each timeline alone; movement in the other layer cannot satisfy this check.
                    for layer, region, phases in [
                        (canopy, dict(x=32, y=32, width=600, height=180), (2, 5.4)),
                        (canopy, dict(x=32, y=640, width=170, height=95), (2, 4.8)),
                        # Left of the petal: only the spreading crest passes through this patch.
                        (petals, dict(x=99, y=652, width=48, height=33), (5.48, 7.5)),
                    ]:
                        frames = []
                        for phase in phases:
                            layer.evaluate('(el, phase) => el.setCurrentTime(phase)', phase)
                            patch = page.screenshot(clip=region)
                            frames.append(Image.open(BytesIO(patch)).convert('RGB'))
                        assert ImageChops.difference(*frames).getbbox(), '动画前后应有可见变化'
                ratios = {}
                for size, width, height in [('desktop', 1440, 900), ('mobile', 390, 844)]:
                    page.set_viewport_size(dict(width=width, height=height))
                    if size == 'mobile':
                        button('歌词').click()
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
                                    capture_detail(page, canopy, petals, out, preview)
                    page.emulate_media(reduced_motion='no-preference')
                assert page.evaluate('audios.length === 1 && audios[0].paused && audios[0].currentTime >= 80')
                print(cover, ratios, flush=True)
                assert min(ratios.values()) >= 4.5, ratios
                page.close()
        finally:
            server.shutdown()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--preview', nargs='?', choices=['landing', 'canopy'], const='landing',
                        help='保存落瓣触水或树冠的动效特写')
    args = parser.parse_args()
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel='msedge', headless=True)
        try:
            exercise(browser, args.preview)
        finally:
            browser.close()
