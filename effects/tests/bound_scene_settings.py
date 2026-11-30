"""Verify bound scene settings in the production player on desktop and phone viewports."""
from functools import partial
from http.server import ThreadingHTTPServer
import json
import re
from threading import Thread

from playwright.sync_api import expect, sync_playwright
from rain_window_browser import DIST, ROOT, SONG, USER, Frontend, mock_api


def verify(browser, base, width, height):
    page = browser.new_page(viewport=dict(width=width, height=height), reduced_motion='reduce')
    page.route('**/api/v1/**', lambda route: mock_api(route, ['#354e58']))
    page.add_init_script('''
      localStorage.setItem('lvdong.vue.player.v1:1:queue', JSON.stringify(%s));
      localStorage.setItem('lvdong.vue.player.v1:1:playback', JSON.stringify({currentKey:'qq:fixture',position:80}));
      sessionStorage.setItem('lvdong.vue.session', JSON.stringify({user:%s,accessToken:'fixture',refreshToken:'fixture'}));
    ''' % (json.dumps([SONG]), json.dumps(USER)))
    page.goto(base)
    button = lambda label: page.get_by_role('button', name=label, exact=True)
    button('展开播放器').click()
    button('播放器设置').click()
    page.get_by_role('tab', name='播放氛围').click()

    def choose(name):
        page.locator('.scene-summary').click()
        page.locator('.scene-choice').get_by_text(name, exact=True).click()
        expect(page.locator('.scene-summary')).to_contain_text(name)

    choose('雨窗暖茶')
    steam = page.get_by_role('switch', name='杯口热气')
    steam.uncheck()
    expect(page.get_by_role('switch', name='窗面流珠')).to_be_checked()
    expect(page.get_by_role('button', name=re.compile('更多效果'))).to_have_count(0)
    expect(button('移除晨雨茶窗')).to_have_count(0)
    choose('春樱渡水')
    expect(steam).to_have_count(0)
    expect(page.get_by_role('switch', name='落瓣与涟漪')).to_be_checked()
    choose('雨窗暖茶')
    expect(steam).not_to_be_checked()
    settings = page.get_by_role('dialog', name='播放器设置')
    out = ROOT / 'frontend/test-results/bound-scene-settings'
    out.mkdir(parents=True, exist_ok=True)
    settings.screenshot(path=out / f'settings-{width}.png')
    library = page.get_by_role('button', name=re.compile('添加封面装饰'))
    library.press('Enter')
    expect(library).to_have_attribute('aria-expanded', 'true')
    button('添加半张夜车票').press('Enter')
    expect(page.locator('[data-effect="night-ticket"]')).to_be_visible()
    expect(button('移除半张夜车票')).to_be_focused()
    button('移除半张夜车票').press('Enter')
    expect(page.locator('[data-effect="night-ticket"]')).to_have_count(0)
    expect(button('添加半张夜车票')).to_be_focused()
    button('恢复场景默认').click()
    expect(steam).to_be_checked()
    assert page.locator('.listening-timeline').inner_text().startswith('1:20')
    page.close()


if __name__ == '__main__':
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(Frontend, static=DIST / 'player-effects')) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as playwright:
                browser = playwright.chromium.launch(channel='msedge', headless=True)
                for size in [(1440, 900), (390, 844)]:
                    verify(browser, f'http://127.0.0.1:{server.server_port}', *size)
                    print(f'{size}: passed', flush=True)
                browser.close()
        finally:
            server.shutdown()
