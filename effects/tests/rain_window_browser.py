"""Verify the WebGL rain scene in the production front end with local media and account fixtures."""

import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import io
import json
from pathlib import Path
import re
from threading import Thread
from urllib.parse import urlsplit
import wave

from PIL import Image
from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parents[2]
DIST = ROOT / 'frontend/dist'
SCENE = '雨夜靠窗 · WebGL'
BACKGROUND = '[data-effect-slot="background"] '
WEBGL = BACKGROUND + '[data-effect="rain-window-gl"]'
PAINTING = BACKGROUND + '[data-effect="city"]'
SONG = dict(songId='fixture', songName='风经过的地方', provider='qq', providerSongId='fixture',
            albumName='THE QUIET HOURS · 安静时分', singers=[dict(name='林间来信')],
            duration='02:00', coverUrl='/api/v1/assets/image/cover.svg')
USER = dict(id='1', username='听音室', email='fixture@example.test')
LYRICS = '\n'.join(f'[{i // 60:02}:{i % 60:02}.00]{text}' for i, text in enumerate([
    '列车停在晚风里', '夜色慢慢漫过玻璃', '窗沿上有一点微光', '留在雨停之前', '风经过的地方',
    '把心事轻轻放下', '路面收起了倒影', '远街零星的灯', '让这束光再停一会', '然后听见回响',
] * 12))


def mock_api(route, cover_color):
    path = urlsplit(route.request.url).path
    if path.endswith('/cover.svg'):
        return route.fulfill(content_type='image/svg+xml', body=f'''<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640">
          <rect width="640" height="640" fill="{cover_color[0]}"/><path fill="#cf915e55" d="M0 596 640 242v170L0 640Z"/>
          <path fill="#566d6e" d="M0 610 640 362v278H0Z"/><path fill="#f7d99e" d="M432 340h129v17H432Z"/>
          <text x="54" y="113" font-family="Georgia" font-size="36" fill="#dda975">THE QUIET HOURS</text>
          <text x="52" y="192" font-family="Georgia" font-size="59" fill="#dda975">Where wind goes</text></svg>''')
    if '/music-providers/qq/' in path:
        data = None
        if path.endswith('/connection'):
            data = dict(configured=True, connected=True, needsReconnect=False)
        elif path.endswith('/daily-songs'):
            data = [SONG]
        elif path.endswith('/playlists'):
            data = dict(favorite=dict(items=[], total=0), created=[], collected=[])
        elif path.endswith('/lyrics'):
            data = dict(lyric=LYRICS)
        elif path.endswith('/playback'):
            data = dict(url='/fixture.wav', preview=False, quality='fixture')
        return route.fulfill(json=dict(code=0, data=data, message=''))
    return route.fulfill(json=dict(success=True, user=USER, tokens=dict(accessToken='fixture', refreshToken='fixture')))


def luma(rgb):
    parts = [v / 255 for v in rgb[:3]]
    return sum((v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4) * w
               for v, w in zip(parts, (0.2126, 0.7152, 0.0722)))


def measure_lyrics(page):
    rects = page.locator('.lyrics-scroll').evaluate('''scroll => {
      const viewport = scroll.getBoundingClientRect();
      const pixel = document.createElement('canvas').getContext('2d', {willReadFrequently: true});
      return Array.from(scroll.querySelectorAll('button')).flatMap(button => {
        const range = document.createRange();
        range.selectNodeContents(button.querySelector('.lyric-text'));
        pixel.fillStyle = getComputedStyle(button).color;
        pixel.fillRect(0, 0, 1, 1);
        const rgb = Array.from(pixel.getImageData(0, 0, 1, 1).data.slice(0, 3));
        return Array.from(range.getClientRects()).flatMap(({left, right, top, bottom}) =>
          top > viewport.top + viewport.height * 0.13 && bottom < viewport.top + viewport.height * 0.79
            ? [{left, right, top, bottom, rgb}] : []);
      });
    }''')
    assert rects, '没有可测量的歌词'
    style = page.add_style_tag(content='.lyrics-scroll button { -webkit-text-fill-color: transparent !important; }')
    try:
        image = Image.open(io.BytesIO(page.screenshot())).convert('RGB')
    finally:
        style.evaluate('element => element.remove()')
    ratios = []
    for rect in rects:
        text_luma = luma(rect['rgb'])
        for x in range(round(rect['left']), round(rect['right']), 4):
            for y in range(round(rect['top']), round(rect['bottom']), 4):
                bg = luma(image.getpixel((x, y)))
                ratios.append((max(text_luma, bg) + 0.05) / (min(text_luma, bg) + 0.05))
    return round(min(ratios), 2)


class Frontend(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, '.mjs': 'text/javascript', '.webp': 'image/webp'}

    def __init__(self, *args, static, **kwargs):
        self.static = static
        super().__init__(*args, directory=DIST, **kwargs)

    def translate_path(self, path):
        path = urlsplit(path).path
        if path.startswith('/player-effects/'):
            candidate = (self.static / path.removeprefix('/player-effects/')).resolve()
            if candidate.is_relative_to(self.static) and candidate.is_file():
                return str(candidate)
        return super().translate_path(path)

    def do_GET(self):
        if self.path == '/fixture.wav':
            audio = io.BytesIO()
            with wave.open(audio, 'wb') as output:
                output.setparams((1, 2, 8000, 0, 'NONE', ''))
                output.writeframes(bytes(8000 * 120 * 2))
            body = audio.getvalue()
            requested = re.fullmatch(r'bytes=(\d+)-(\d*)', self.headers.get('Range', ''))
            if requested:
                first = int(requested[1])
                last = min(int(requested[2]) if requested[2] else len(body) - 1, len(body) - 1)
                self.send_response(206)
                self.send_header('Content-Range', f'bytes {first}-{last}/{len(body)}')
                body = body[first:last + 1]
            else:
                self.send_response(200)
            self.send_header('Content-Type', 'audio/wav')
            self.send_header('Accept-Ranges', 'bytes')
            self.send_header('Content-Length', len(body))
            self.end_headers()
            self.wfile.write(body)
        else:
            super().do_GET()

    def log_message(self, *_):
        pass


def exercise(browser, base, out):
    cover_color = ['#12252e']
    page = browser.new_page(viewport=dict(width=1440, height=900), color_scheme='dark')
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.route('**/api/v1/**', lambda route: mock_api(route, cover_color))
    page.add_init_script('''
      const NativeAudio = Audio;
      window.audios = [];
      window.Audio = class extends NativeAudio { constructor() { super(); audios.push(this); } };
      const draw = WebGL2RenderingContext.prototype.drawArrays;
      WebGL2RenderingContext.prototype.drawArrays = function (...args) {
        this.canvas.testFrames = (this.canvas.testFrames ?? 0) + 1;
        return draw.apply(this, args);
      };
      localStorage.setItem('lvdong.vue.player.v1:1:queue', JSON.stringify(%s));
      localStorage.setItem('lvdong.vue.player.v1:1:playback', JSON.stringify({currentKey:'qq:fixture', position:80}));
      sessionStorage.setItem('lvdong.vue.session', JSON.stringify({user:%s, accessToken:'fixture',refreshToken:'fixture'}));
    ''' % (json.dumps([SONG]), json.dumps(USER)))
    page.goto(base)
    page.wait_for_load_state('networkidle')
    page.get_by_role('button', name='展开播放器', exact=True).click()

    def open_settings(tab):
        page.get_by_role('button', name='播放器设置', exact=True).click()
        page.get_by_role('tab', name=tab, exact=True).click()

    def close_settings():
        page.get_by_role('button', name='关闭播放器设置', exact=True).click()

    def choose_scene(name):
        page.get_by_role('button', name=re.compile('切换场景')).click()
        page.locator('.scene-choice').get_by_text(name, exact=True).click()

    open_settings('播放氛围')
    choose_scene('雨夜靠窗')
    expect(page.locator(PAINTING)).to_be_visible()
    # Capability failure during a manual switch retains the active image and preference.
    page.evaluate('''() => {
      window.getNativeContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        return type === 'webgl2' ? null : getNativeContext.call(this, type, ...args);
      };
    }''')
    choose_scene(SCENE)
    expect(page.get_by_role('status').filter(has_text='无法启动 WebGL 2')).to_be_visible()
    expect(page.locator(PAINTING)).to_be_visible()
    page.evaluate('() => { HTMLCanvasElement.prototype.getContext = getNativeContext; }')
    page.get_by_role('status').filter(has_text='无法启动 WebGL 2').get_by_role('button', name='重试').click()
    canvas = page.locator(WEBGL + ' canvas')
    expect(canvas).to_be_visible()
    expect(page.locator(PAINTING)).to_have_count(0)
    expect(page.locator('[data-effect="rainfall"]')).to_be_visible()
    page.get_by_role('slider', name='水痕强度').fill('0.9')
    close_settings()
    assert page.evaluate('audios.length === 1 && audios[0].paused')
    page.get_by_role('button', name='播放', exact=True).click()
    try:
        page.wait_for_function('audios[0].currentTime >= 80 && !audios[0].paused', timeout=12000)
    except Exception:
        print(page.evaluate('''() => { const a = audios[0]; return {time: a.currentTime, duration: a.duration,
          paused: a.paused, source: a.currentSrc, error: a.error?.message}; }'''))
        raise
    page.wait_for_function(f'document.querySelector({json.dumps(WEBGL + " canvas")}).testFrames > 10')
    page.screenshot(path=out / 'rain-window-desktop.png')
    page.get_by_role('button', name='暂停', exact=True).click()
    page.wait_for_function("audios[0].paused && !document.querySelector('.listening-player').classList.contains('is-playing')")
    page.evaluate('() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
    frames = canvas.evaluate('el => el.testFrames')
    page.wait_for_timeout(320)
    assert canvas.evaluate('el => el.testFrames') == frames
    ratios = {'desktop-dark': measure_lyrics(page)}

    open_settings('外观')
    page.get_by_role('radio', name='亮色').check()
    close_settings()
    ratios['desktop-light'] = measure_lyrics(page)
    page.set_viewport_size(dict(width=390, height=844))
    page.get_by_role('button', name='歌词', exact=True).click()
    ratios['mobile-light'] = measure_lyrics(page)
    page.screenshot(path=out / 'rain-window-mobile-light.png')
    open_settings('外观')
    page.get_by_role('radio', name='暗色').check()
    close_settings()
    ratios['mobile-dark'] = measure_lyrics(page)
    page.screenshot(path=out / 'rain-window-mobile-lyrics.png')
    page.get_by_role('button', name='封面', exact=True).click()
    expect(page.locator('.album-art')).to_be_visible()
    page.locator('.album-art').evaluate('async el => { await Promise.all(el.getAnimations({subtree:true}).filter(a => a.effect.getTiming().iterations !== Infinity).map(a => a.finished)); }')
    page.screenshot(path=out / 'rain-window-mobile-cover.png')

    page.emulate_media(reduced_motion='reduce')
    expect(canvas).to_have_count(0)
    expect(page.locator(WEBGL + ' img')).to_be_visible()
    page.get_by_role('button', name='歌词', exact=True).click()
    ratios['mobile-static-dark'] = measure_lyrics(page)
    open_settings('外观')
    page.get_by_role('radio', name='亮色').check()
    close_settings()
    ratios['mobile-static-light'] = measure_lyrics(page)
    page.emulate_media(reduced_motion='no-preference')
    expect(canvas).to_be_visible()
    # Force actual loss of this GPU context and confirm the host serves the static image.
    canvas.evaluate("el => el.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()")
    expect(page.locator(WEBGL + ' img')).to_be_visible()
    open_settings('播放氛围')
    expect(page.get_by_text('图形上下文已丢失，显示静态画面')).to_be_visible()
    choose_scene('雨夜靠窗')
    expect(page.locator(PAINTING)).to_be_visible()
    assert page.evaluate('audios.length === 1 && audios[0].currentTime >= 80 && audios[0].paused')
    assert not errors, errors
    assert min(ratios.values()) >= 4.5, ratios
    print(json.dumps(dict(browser=browser.version, renderer='SwiftShader', lyricContrast=ratios), ensure_ascii=False))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--static', type=Path, default=DIST / 'player-effects')
    parser.add_argument('--out', type=Path, default=ROOT / 'frontend/test-results/rain-window-webgl')
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(Frontend, static=args.static.resolve())) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as playwright:
                browser = playwright.chromium.launch(channel='msedge', headless=True, args=[
                    '--enable-webgl', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
                    '--autoplay-policy=no-user-gesture-required',
                ])
                try:
                    exercise(browser, f'http://127.0.0.1:{server.server_port}', args.out)
                finally:
                    browser.close()
        finally:
            server.shutdown()
