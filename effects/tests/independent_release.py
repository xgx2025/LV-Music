"""Production bundle + isolated MySQL/Boot + Edge. QQ responses use a local audio fixture.
Run after npm run build and mvn verify. Requires Python Playwright, MySQL 8, FFmpeg, Java and Node 24.
"""
import hashlib
import http.client
import io
from PIL import Image
import json
import os
import re
from pathlib import Path
import shutil
import socket
import subprocess
import tempfile
import threading
import time
from contextlib import ExitStack
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.request import urlopen
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[2]
RUN = Path(tempfile.mkdtemp(dir=ROOT / "target", prefix="effects-e2e-"))
DIST = ROOT / "frontend/dist"
DB = "effect_acceptance"
ID = "glass-refraction"
FLAGS = getattr(subprocess, "CREATE_NO_WINDOW", 0)
print("Evidence:", RUN, flush=True)


def free_port():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def wait_until(check):
    for _ in range(120):
        try:
            if check():
                return
        except OSError:
            pass
        time.sleep(.25)
    raise RuntimeError("Service startup failed: " + str(RUN))


def exercise(page, browser_version, base, env):
    art = base + "/A.svg"
    local = dict(songId="1", songName="A", singers=[dict(name="Fixture")], coverUrl=art,
                 lyricUrl="static/lrc/a.lrc", duration="03:00")
    daily = [dict(local, provider="qq", songId=k, providerSongId=k, songName=k,
                  coverUrl=base + "/" + k + ".svg") for k in ["B", "C"]]

    def qq(route):
        path = urlparse(route.request.url).path
        data = {"connection": {"connected": True}, "daily-songs": daily, "playlists": {"items": []},
                "playback": {"url": base + "/fixture.wav", "preview": False},
                "lyrics": {"lyric": "[00:00]"+path.split("/")[-2]+" · 当城市慢慢安静\n[00:30]听见自己的回响\n[01:20]此刻就是远方"}}[path.split("/")[-1]]
        route.fulfill(json={"code": 0, "data": data})
    page.route("**/music-providers/qq/**", qq)
    response = page.request.post(base + "/api/v1/session/login", data={"email": "room@example.test", "password": "fixture-pass"})
    login = response.json()
    assert login["success"]
    seed = {"user": login["user"], **login["tokens"]}
    page.add_init_script("""if(!sessionStorage.getItem('test-seeded')){
      sessionStorage.setItem('test-seeded','1');
      sessionStorage.setItem('lvdong.vue.session',JSON.stringify(%s));
      localStorage.setItem('lvdong.vue.player.v1:1:queue',JSON.stringify([%s]));
      localStorage.setItem('lvdong.vue.player.v1:1:playback',JSON.stringify({currentKey:'local:1',position:80}));
      localStorage.setItem('lvdong.player.listeningMood','rain');
    }
    window.audios=[];const NativeAudio=Audio;
    window.Audio=class extends NativeAudio{constructor(){super();audios.push(this)}};
    """ % (json.dumps(seed), json.dumps(local)))
    requests, errors, contrasts = [], [], []
    def frame_interval():
        return page.evaluate("""() => new Promise(resolve => {let last=0,times=[];
          function tick(now){if(last)times.push(now-last);last=now;
            if(times.length<60)requestAnimationFrame(tick);else{times.sort((a,b)=>a-b);resolve({p50:times[30],p95:times[57]})}}
          requestAnimationFrame(tick)})""")
    def open_settings(tab):
        page.get_by_role("button", name="播放器设置", exact=True).click()
        page.get_by_role("tab", name=tab, exact=True).click()

    def contrast(theme,track):
        open_settings("外观")
        page.locator('input[name=player-theme][value='+theme+']').check()
        page.keyboard.press("Escape")
        page.wait_for_timeout(1200)
        text = page.locator('.lyrics-scroll button[aria-current="true"] .lyric-text')
        expect(text).to_be_visible()
        color = text.evaluate("(el)=>getComputedStyle(el).color")
        rect = text.bounding_box()
        x,y = int(rect["x"]+10),int(rect["y"]+rect["height"]/2)
        def lum(rgb):
            a=[v/255 for v in rgb[:3]]
            a=[v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in a]
            return sum(c*w for c,w in zip(a,[.2126,.7152,.0722]))
        fg=lum(list(map(int,re.findall(r"\d+",color)[:3])))
        samples=[]
        text.evaluate("el=>el.style.visibility='hidden'")
        try:
            for _ in range(3):
                bg=lum(Image.open(io.BytesIO(page.screenshot())).getpixel((x,y)))
                samples.append((max(fg,bg)+.05)/(min(fg,bg)+.05))
        finally: text.evaluate("el=>el.style.removeProperty('visibility')")
        contrasts.append([theme,track,round(min(samples),2)])
        assert min(samples)>=4.5,(theme,track,samples)
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("response", lambda r: requests.append([r.status, urlparse(r.url).path]))
    page.goto(base)
    expect(page.locator(".daily-play")).to_be_enabled()
    expect(page.locator(".mini-track-copy strong")).to_have_text("A")
    expect(page.locator(".listening-timeline")).to_contain_text("1:20")
    page.locator(".mini-track").click()
    settings = page.get_by_role("dialog", name="播放器设置", exact=True)
    toggle = page.get_by_role("button", name="播放器设置", exact=True)
    toggle.click()
    expect(page.get_by_role("tab", name="外观")).to_be_focused()
    page.screenshot(path=str(RUN/"settings-appearance.png"))
    page.get_by_role("switch", name="专注聆听").check()
    expect(page.locator(".listening-player")).to_have_class(re.compile(r"\bis-focused\b"))
    page.get_by_role("switch", name="专注聆听").uncheck()
    page.get_by_role("tab", name="外观").press("ArrowRight")
    expect(page.get_by_role("tab", name="播放氛围")).to_be_focused()
    master = page.get_by_role("switch", name="播放氛围")
    master.uncheck()
    expect(settings).to_contain_text("当前组合已保留")
    expect(settings.get_by_role("group", name="已保存的搭配 3")).to_contain_text("已暂停")
    settings.get_by_role("button", name=re.compile("更多效果")).click()
    expect(page.get_by_role("button", name="替换当前背景落日与群山", exact=True)).to_be_disabled()
    master.check()
    expect(settings.locator(".mix .state-mark [data-icon=check]")).to_have_count(3)
    expect(page.locator(".edge-glint")).to_have_count(1)
    page.screenshot(path=str(RUN/"settings-desktop.png"))
    page.get_by_role("tab", name="外观").click()
    page.get_by_role("radio", name="亮色", exact=True).check()
    page.get_by_role("tab", name="播放氛围").click()
    replace = page.get_by_role("button", name="替换当前背景落日与群山", exact=True)
    tip = page.get_by_role("tooltip")
    page.get_by_role("button", name="添加乐句刻线", exact=True).scroll_into_view_if_needed()
    replace.hover()
    expect(tip).to_have_text("替换当前背景")
    expect(replace.locator(".action-label")).to_have_text("替换背景")
    settings.screenshot(path=str(RUN/"effect-actions-desktop.png"))
    page.keyboard.press("Escape")
    expect(tip).to_have_count(0)
    expect(settings).to_be_visible()
    replace.focus()
    page.keyboard.press("Tab")
    page.keyboard.press("Shift+Tab")
    expect(replace).to_be_focused()
    expect(tip).to_have_text("替换当前背景")
    replace.press("Enter")
    expect(page.locator(".solar-disc")).to_be_visible()
    expect(page.locator(".edge-glint")).to_have_count(1)
    page.get_by_role("button", name="恢复场景默认", exact=True).click()
    expect(page.locator(".solar-disc")).to_have_count(0)
    page.keyboard.press("Escape")
    expect(toggle).to_be_focused()
    open_settings("播放氛围")
    rain = page.get_by_role("button", name="雨夜靠窗", exact=True)
    page.locator(".scene-summary").click()
    expect(rain).to_have_attribute("aria-pressed", "true")
    page.get_by_role("button", name="移除斜雨", exact=True).click()
    expect(settings.locator(".mix")).not_to_contain_text("斜雨")
    settings.get_by_role("button", name=re.compile("更多效果")).click()
    expect(settings.get_by_role("button", name="添加斜雨", exact=True)).to_be_enabled()
    expect(page.locator(".droplet")).to_have_count(0)
    expect(page.locator(".edge-glint")).to_have_count(1)
    page.get_by_role("button", name="声纹拓印", exact=True).click()
    expect(page.locator(".groove-strip")).to_have_count(1)
    page.locator(".scene-summary").click()
    rain.click()
    expect(page.locator(".edge-glint")).to_have_count(1)
    expect(page.locator(".droplet")).to_have_count(0)
    expect(page.get_by_text("玻璃折射",exact=True)).to_have_count(0)
    assert page.evaluate("audios.length===1 && audios[0].paused && !audios[0].src")
    page.keyboard.press("Escape")
    page.locator(".room-collapse").click()
    page.locator(".listening-play").click()
    page.wait_for_function("audios[0].currentTime>=80 && !audios[0].paused", timeout=45000)
    page.locator(".listening-play").click()
    page.reload()
    expect(page.locator(".mini-track-copy strong")).to_have_text("A")
    expect(page.locator(".daily-play")).to_be_enabled()
    page.locator(".listening-play").click()
    page.wait_for_function("audios[0].currentTime>=80 && !audios[0].paused", timeout=45000)
    page.locator(".mini-track").click()
    open_settings("播放氛围")
    expect(page.get_by_text("玻璃折射",exact=True)).to_have_count(0)
    page.keyboard.press("Escape")
    start = page.evaluate("""() => { window.beforeAudio=audios[0]; return {t:beforeAudio.currentTime,src:beforeAudio.src,nav:performance.timeOrigin,queue:localStorage.getItem('lvdong.vue.player.v1:1:queue')} }""")
    def cmd(*args, success=True):
        result = subprocess.run(["node", *map(str,args)],cwd=ROOT,env=env, capture_output=True,text=True,encoding="utf8")
        assert (result.returncode == 0) == success, result.stderr
    pack = RUN / "package"
    publish = ("effects/release.mjs", "publish", pack, RUN / "player-effects")
    host_build = next(f for f in (DIST / "assets").glob("index-*.js"))
    host_hash = hashlib.sha256(host_build.read_bytes()).hexdigest()
    assert ID.encode() not in host_build.read_bytes()
    frame_before = frame_interval()
    cmd("effects/glass-refraction/build.mjs",pack)
    cmd(*publish)
    cmd(*publish)
    assert page.request.get(base + "/player-effects/catalog.json").json()["releases"][0]["version"]=="1.0.0"
    entry = pack / "renderer.mjs"
    original = entry.read_bytes()
    entry.write_bytes(original+b"\n// changed")
    cmd(*publish,success=False)
    entry.write_bytes(original)
    open_settings("播放氛围")
    add = page.get_by_role("button",name="添加玻璃折射",exact=True)
    settings.get_by_role("button", name=re.compile("添加封面装饰")).click()
    expect(add).to_be_visible()
    assert not any(path.endswith("renderer.mjs") for _,path in requests)
    add.click()
    layer = page.locator('[data-effect="glass-refraction"]')
    expect(layer).to_be_visible()
    slider = page.get_by_role("slider",name="折射强度")
    slider.press("Home")
    for _ in range(16): slider.press("ArrowRight")
    expect(layer.locator(":scope > div")).to_have_css("opacity","0.8")
    assert page.evaluate("audios.length===1 && beforeAudio===audios[0] && !beforeAudio.paused")
    frame_after = frame_interval()
    # Media waiting/playing are synthetic here. The audio element itself is playing real HLS.
    page.evaluate("audios[0].dispatchEvent(new Event('waiting'))")
    expect(page.locator(".edge-glint")).to_have_css("animation-play-state","paused")
    page.evaluate("audios[0].dispatchEvent(new Event('playing'))")
    expect(page.locator(".edge-glint")).to_have_css("animation-play-state","running")
    end = page.evaluate("audios[0].currentTime")
    assert end > start["t"] and page.evaluate("audios[0].src") == start["src"]
    assert page.evaluate("performance.timeOrigin") == start["nav"]
    assert page.evaluate("localStorage.getItem('lvdong.vue.player.v1:1:queue')") == start["queue"]
    assert hashlib.sha256(host_build.read_bytes()).hexdigest() == host_hash
    remove = page.get_by_role("button",name="移除玻璃折射",exact=True)
    remove.click()
    expect(layer).to_have_count(0)
    assert page.evaluate("audios[0]===beforeAudio && !audios[0].paused && audios[0].currentTime>=beforeAudio.currentTime")
    add.click()
    expect(layer).to_be_visible()
    # A runtime fault degrades just this layer and keeps the user's selection.
    layer.evaluate("(e)=>e.dispatchEvent(new Event('webglcontextlost'))")
    expect(layer.locator(":scope > img")).to_be_visible()
    page.locator(".atmosphere-settings .item").filter(has=remove).get_by_text("重试",exact=True).click()
    expect(layer.locator(":scope > div")).to_be_visible()
    page.keyboard.press("Escape")
    page.emulate_media(reduced_motion="reduce")
    expect(layer.locator(":scope > img")).to_be_visible()
    page.emulate_media(reduced_motion="no-preference")
    expect(layer.locator(":scope > div")).to_be_visible()
    contrast("dark","white")
    contrast("light","white")
    page.screenshot(path=str(RUN/"desktop.png"))
    page.locator(".room-collapse").click()
    for k in ["B","C"]:
        page.locator(f'.song-row[data-song-key="qq:{k}"] .row-play').click()
    expect(page.locator(".mini-track-copy strong")).to_have_text("C")
    page.wait_for_function("audios[0].currentSrc.endsWith('/fixture.wav') && !audios[0].paused && audios[0].currentTime>0")
    page.locator(".mini-track").click()
    expect(page.locator(".album-art:not([inert])")).to_have_attribute("data-track-key","qq:C")
    expect(page.locator(".immersive-lyrics")).to_contain_text("C")
    page.get_by_role("button",name="上一首",exact=True).click()
    expect(page.locator(".immersive-lyrics")).to_contain_text("B")
    contrast("dark","near-black")
    contrast("light","near-black")
    page.get_by_role("button",name="下一首",exact=True).click()
    expect(page.locator(".immersive-lyrics")).to_contain_text("C")
    contrast("light","red")
    contrast("dark","red")
    page.set_viewport_size({"width":390,"height":844})
    open_settings("播放氛围")
    assert settings.evaluate("el => el.matches(':modal') && el.getBoundingClientRect().bottom === innerHeight")
    page.screenshot(path=str(RUN/"settings-mobile.png"))
    settings.get_by_role("button", name=re.compile("更多效果")).click()
    replace.scroll_into_view_if_needed()
    expect(replace.locator(".action-label")).to_be_visible()
    assert replace.evaluate("el => el.offsetWidth >= 44 && el.offsetHeight >= 44")
    settings.screenshot(path=str(RUN/"effect-actions-mobile.png"))
    page.mouse.click(8, 8)
    expect(settings).to_have_count(0)
    expect(toggle).to_be_focused()
    page.get_by_role("button",name="歌词",exact=True).click()
    expect(page.locator('.mobile-lyrics .lyric-text').first).to_be_visible()
    page.wait_for_timeout(700)
    page.screenshot(path=str(RUN/"mobile-lyrics.png"))
    page.get_by_role("button",name="播放队列",exact=True).click()
    expect(page.locator(".room-queue")).to_be_visible()
    page.keyboard.press("Escape")
    expect(page.locator(".room-queue")).to_have_count(0)
    # Publish a newer version while the old instance stays mounted.
    metadata = pack / "manifest.json"
    m = json.loads(metadata.read_text("utf8"))
    m["version"]="1.1.0"
    metadata.write_text(json.dumps(m,ensure_ascii=False),encoding="utf8")
    cmd(*publish)
    open_settings("播放氛围")
    expect(remove).to_be_visible()
    assert not any("1.1.0/renderer" in path for _,path in requests)
    remove.click()
    settings.get_by_role("button", name=re.compile("添加封面装饰")).click()
    expect(add).to_be_visible()
    page.route("**/1.1.0/renderer.mjs",lambda route: route.fulfill(status=404))
    add.click()
    expect(page.get_by_text("效果资源暂不可用",exact=True)).to_be_visible()
    expect(layer).to_have_count(0)
    page.unroute("**/1.1.0/renderer.mjs")
    add.click()
    expect(remove).to_be_visible()
    assert any(path.endswith("1.1.0/renderer.mjs") and code==200 for code,path in requests)
    cmd("effects/release.mjs","allow",RUN / "player-effects",ID,"1.0.0")
    expect(tip).to_have_count(0)
    page.keyboard.press("Escape")
    open_settings("播放氛围")
    remove.click()
    settings.get_by_role("button", name=re.compile("添加封面装饰")).click()
    expect(add).to_be_visible()
    add.click()
    expect(remove).to_be_visible()
    # Simulate only the catalog and package origin failing. Auth and page shell remain reachable.
    page.route("**/player-effects/**", lambda route: route.abort())
    page.reload()
    page.locator(".mini-track").click()
    expect(layer.locator(":scope > div")).to_be_visible()
    cached_module = base + "/player-effects/" + ID + "/1.0.0/renderer.mjs"
    page.evaluate("async url=>(await caches.open('lvdong-effects-v1')).delete(url)",cached_module)
    page.reload()
    page.locator(".mini-track").click()
    expect(layer.locator(":scope > img")).to_be_visible()
    page.unroute("**/player-effects/**")
    allow = ("effects/release.mjs","allow",RUN / "player-effects",ID)
    catalog_path = RUN / "player-effects/catalog.json"
    previous_catalog = catalog_path.read_bytes()
    cmd(*allow,"9.9.9",success=False)
    assert catalog_path.read_bytes() == previous_catalog
    cmd(*allow)
    open_settings("播放氛围")
    expect(layer).to_have_count(0)
    expect(add).to_have_count(0)
    cmd(*allow,"1.0.0")
    page.keyboard.press("Escape")
    open_settings("播放氛围")
    settings.get_by_role("button", name=re.compile("添加封面装饰")).click()
    expect(add).to_be_visible()
    assert not errors,errors
    relevant = [r for r in requests if r[1].startswith("/player-effects/")]
    evidence = dict(browser=browser_version,host=host_build.name,sha256=host_hash,plugin=ID+"/1.0.0",start=start["t"],end=end,requests=relevant,contrast=contrasts,frameIntervalsMs=[frame_before,frame_after])
    (RUN/"evidence.json").write_text(json.dumps(evidence,indent=2))
    print(json.dumps(evidence),flush=True)


def run():
    mysql_port, boot_port = free_port(), free_port()
    env = {**os.environ, "DB_USERNAME":"root","DB_PASSWORD":"",
           "DB_URL":f"jdbc:mysql://127.0.0.1:{mysql_port}/{DB}?useSSL=false&allowPublicKeyRetrieval=true",
           "STORAGE_ROOT":str(RUN),"LEGACY_STORAGE_ROOT":str(RUN),"LEGACY_AUDIO_ROOT":str(RUN),
           "HLS_ROOT_DIR":str(RUN/"hls"),"PORT":str(boot_port)}
    env.pop("MYSQL_PWD",None)
    client = ["--no-defaults","--protocol=TCP","--host=127.0.0.1",f"--port={mysql_port}","--user=root","--skip-password"]
    def sql(statement, db=True):
        subprocess.run(["mysql",*client,*(["--database="+DB] if db else [])],input=statement.encode(),
                       stdout=subprocess.DEVNULL,check=True,creationflags=FLAGS)
    with ExitStack() as cleanup:
        log = cleanup.enter_context((RUN/"services.log").open("wb"))
        def start(cmd):
            return subprocess.Popen(cmd,cwd=RUN,env=env,stdout=log,stderr=log,creationflags=FLAGS)
        subprocess.run(["mysqld","--no-defaults","--initialize-insecure","--datadir="+str(RUN/"db")],cwd=RUN,stdout=log,stderr=log,check=True,creationflags=FLAGS)
        db = start(["mysqld","--no-defaults","--datadir="+str(RUN/"db"),"--bind-address=127.0.0.1",f"--port={mysql_port}","--mysqlx=0","--skip-log-bin"])
        cleanup.callback(lambda: db.wait(timeout=30))
        cleanup.callback(subprocess.run,["mysqladmin",*client,"shutdown"],stdout=log,stderr=log)
        wait_until(lambda: subprocess.run(["mysql",*client,"--execute=SELECT 1"],stdout=log,stderr=log).returncode==0)
        sql("CREATE DATABASE "+DB+" CHARACTER SET utf8mb4",False)
        scripts = ROOT/"backend/src/main/resources/db"
        for script in sorted(scripts.glob("*.sql")):
            sql(script.read_text("utf-8"))
        static_root = RUN / "player-effects"
        static_root.mkdir()
        (static_root / "catalog.json").write_text(json.dumps({"complete":True,"releases":[]}))
        pwd = hashlib.md5(b"fixture-pass").hexdigest()
        media = RUN/"fixture.wav"
        subprocess.run(["ffmpeg","-v","error","-f","lavfi","-i","sine=frequency=320:duration=180",str(media)],check=True)
        sql(f"INSERT INTO users(id,username,email,password,state,avatar,created_at) VALUES(1,'Room','room@example.test','{pwd}',0,'',NOW());"
            f"INSERT INTO songs(id,name,duration,audio_url,state) VALUES(1,'A','03:00','{media.as_posix()}',1)")
        lrc=RUN/"static/lrc/a.lrc"
        lrc.parent.mkdir(parents=True)
        lrc.write_text("[00:00]风经过的地方\n[00:40]有你留下的微光\n[01:20]把喧嚣留在远方",encoding="utf8")
        boot=start(["java","-jar",str(next((ROOT/"backend/target").glob("*.jar"))),"--server.address=127.0.0.1"])
        cleanup.callback(lambda: boot.wait(timeout=30))
        cleanup.callback(boot.terminate)
        wait_until(lambda: urlopen(f"http://127.0.0.1:{boot_port}/api/v1/search?keyword=fixture",timeout=1).status==200)
        class Handler(SimpleHTTPRequestHandler):
            extensions_map={**SimpleHTTPRequestHandler.extensions_map,".mjs":"text/javascript"}
            def log_message(self,*args): pass
            def copyfile(self,source,outputfile):
                try: super().copyfile(source,outputfile)
                except (ConnectionAbortedError,ConnectionResetError,BrokenPipeError): pass
            def translate_path(self,path):
                part=urlparse(path).path.lstrip("/")
                if ".." in Path(part).parts or ":" in part or "\\" in part: return str(RUN/"missing")
                if part in ["B.svg","C.svg"]: return str(DIST/"favicon.svg")
                if part=="fixture.wav" or part.startswith("player-effects/"): return str(RUN/part)
                return str(DIST/(part or "index.html"))
            def proxy(self):
                conn=http.client.HTTPConnection("127.0.0.1",boot_port,timeout=30)
                try:
                    data=self.rfile.read(int(self.headers.get("Content-Length",0)))
                    conn.request(self.command,self.path,data,dict(self.headers))
                    res=conn.getresponse()
                    body=res.read()
                    self.send_response(res.status)
                    self.send_header("Content-Type",res.getheader("Content-Type","application/json"))
                    self.send_header("Content-Length",str(len(body)))
                    self.end_headers()
                    try: self.wfile.write(body)
                    except (ConnectionAbortedError,ConnectionResetError,BrokenPipeError): pass
                finally: conn.close()
            do_POST=proxy
            def do_GET(self):
                if self.path in ["/A.svg","/B.svg","/C.svg"]:
                    color={"/A.svg":"white","/B.svg":"#080808","/C.svg":"#ff0010"}[self.path]
                    body=('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="'+color+'"/></svg>').encode()
                    self.send_response(200);self.send_header("Content-Type","image/svg+xml");self.end_headers();self.wfile.write(body);return
                if self.path.startswith("/api/"): return self.proxy()
                return super().do_GET()
        server=ThreadingHTTPServer(("127.0.0.1",0),Handler)
        threading.Thread(target=server.serve_forever,daemon=True).start()
        cleanup.callback(server.server_close)
        cleanup.callback(server.shutdown)
        with sync_playwright() as p:
            browser=p.chromium.launch(channel="msedge",headless=True)
            try: exercise(browser.new_page(viewport={"width":1440,"height":900}),browser.version,
                          f"http://127.0.0.1:{server.server_port}",env)
            finally: browser.close()

if __name__=="__main__":
    run()
