# 官方播放氛围包

前端通过同源静态文件 `/player-effects/catalog.json` 发现已上架的场景和效果。Vite 开发服务直接提供[静态目录](../frontend/public/player-effects/catalog.json)，生产构建会复制到 `dist/player-effects/`。包格式见[宿主契约](../design/player-effects/SPEC.md)。

## 构建和上架

使用 Node.js 24，从仓库根目录执行。第一条命令需要一个全新的输出目录。第二条命令把包发布到前端静态目录；更新已部署的站点时，将最后一个参数换成线上提供 `/player-effects/` 的文件系统目录。

```sh
node effects/glass-refraction/build.mjs glass-package-1.0.0
node effects/release.mjs publish glass-package-1.0.0 frontend/public/player-effects
```

「抱片海獭」构建时把透明珐琅图嵌入模块。「走带计时窗」用 CSS 绘制表壳、卷盘和数字，源码目录即可作为发布包。

```sh
node effects/sleeve-otter/build.mjs otter-package-1.1.0
node effects/release.mjs publish otter-package-1.1.0 frontend/public/player-effects
node effects/release.mjs publish effects/tape-counter frontend/public/player-effects
```

两件作品在「可添加的效果」中独立选择。海獭 1.1.0 的铜扣落在封套右侧，顶部留出约七分之一给封面题字，计时窗位于左下角。海獭的透明素材由图像生成工具制作，绘制要点是闭眼抱片的轮廓、青绿色耳机、朱红唱片圆标，以及与挂钩对齐的黄铜吊环。开唱时绕吊环轻摆约两秒，专注模式下静止。计时窗默认显示已播时间，也能切换到从 1 开始的歌词句序。有声无词时，句序窗显示空刻度。系统选择减少动态效果时，两件作品都使用同位置的透明静态图，计时窗留空，播放时间仍可从主进度条读取。

「半张夜车票」夹在封套右下，开曲时纸角轻颤。「随身听耳机」挂在左侧，耳塞下方的线弧随播放缓慢摆动。两件均可独立试戴和关闭动效。从各自的 SVG 原稿构建同位置静态图、局部放大预览及独立模块，输出目录需为新目录。

```sh
node effects/sleeve-art/build.mjs effects/night-ticket night-ticket-package
node effects/release.mjs publish night-ticket-package frontend/public/player-effects
node effects/sleeve-art/build.mjs effects/pocket-earbud pocket-earbud-package
node effects/release.mjs publish pocket-earbud-package frontend/public/player-effects
```

环境叠层也能独立添加。「旋落的翅果」适合落日侧影，小屏只保留左侧近景的一枚。「末班车的窗影」适合雨夜靠窗，暖色车窗在左侧短暂经过，每 44 秒一趟。两款使用同一 SVG 构建工具，预览复用原画里的翅果与车窗。

```sh
node effects/sleeve-art/build.mjs effects/maple-samara maple-samara-package
node effects/release.mjs publish maple-samara-package frontend/public/player-effects
node effects/sleeve-art/build.mjs effects/last-train last-train-package
node effects/release.mjs publish last-train-package frontend/public/player-effects
```

「雨夜靠窗 · WebGL」引用「雨玻璃夜景」及原雨夜的斜雨与边缘回光。在「切换场景」中选择完整组合，也可以在其他场景只替换背景。两个输出目录都须为新目录，先上架背景，再上架引用它的场景。

```sh
node effects/rain-window-gl/build.mjs rain-window-package rain-webgl-scene
node effects/release.mjs publish rain-window-package frontend/public/player-effects
node effects/release.mjs publish rain-webgl-scene frontend/public/player-effects
```

「春樱渡水」1.7.0 组合「樱汀照水」1.7.0 与「一瓣入水」1.7.0。湖景使用 WebGL 2 加载樱岸底图。片元着色器根据岸线、透视波场和光照方向逐帧绘制折射、浅水光纹和夕照碎光，花冠受光随枝梢轻摆。手机取景保留左岸花枝。环境层用 SVG 在左右两侧绘制远、中、近三层落瓣，并保留左侧触水涟漪。两层随播放、暂停和定位同步，可分别关闭动态。两个构建目录均需为新目录。生产构建后运行 `python -X utf8 effects/tests/spring_blossoms_browser.py --preview drift` 可导出六秒全景动画，也可使用 `--preview canopy` 或 `--preview landing` 导出树冠或触水特写。

```sh
node effects/spring-lake/build.mjs spring-lake-package
node effects/sleeve-art/build.mjs effects/petal-ripple petal-ripple-package
node effects/release.mjs publish spring-lake-package frontend/public/player-effects
node effects/release.mjs publish petal-ripple-package frontend/public/player-effects
node effects/release.mjs publish effects/spring-blossoms frontend/public/player-effects
```

发布工具校验清单、入口导出、资源与配方依赖，先就位完整的版本目录，最后原子替换 `catalog.json`。同版内容一致时可重复发布，改动清单、模块或素材后需提升版本号。发布目录使用 `.catalog-update` 协调并发写入。如果发布进程意外退出，确认该目录没有正在执行的发布任务后，可清理残留的 `.catalog-update` 并重试。

「夜行列车 · 靠窗座」由绑定场景 `window-seat` 与 Three.js 背景 `night-carriage` 组成。在 `frontend/` 安装锁定的构建依赖后，从仓库根目录生成两个新包。模块内嵌车厢、远山和住宅纹理，按需随场景下载。封面、歌词和控制台使用播放器原有组件。

```sh
node effects/night-carriage/build.mjs night-carriage-package window-seat-package
node effects/release.mjs publish night-carriage-package frontend/public/player-effects
node effects/release.mjs publish window-seat-package frontend/public/player-effects
```

生产构建完成后，运行 `python -X utf8 effects/tests/window_seat_browser.py` 可复核正常播放、时间定位、画面降级与歌词可读性。截图与按播放时间采集的动画保存在 `frontend/test-results/night-train/`。

## 回滚和下架

`allow` 接收静态根目录、作品 ID 以及允许展示的完整版本列表。例如，在已发布 1.0.0 和 1.1.0 后，可以保留两版、回滚、下架或恢复旧版。

```sh
node effects/release.mjs allow frontend/public/player-effects glass-refraction 1.0.0 1.1.0
node effects/release.mjs allow frontend/public/player-effects glass-refraction 1.0.0
node effects/release.mjs allow frontend/public/player-effects glass-refraction
node effects/release.mjs allow frontend/public/player-effects glass-refraction 1.0.0
```

回滚和下架通过更新快照生效，历史包文件可用于恢复。浏览器重开设置时获取最新目录；版本文件允许长期缓存。发布前端静态文件到其他服务器时，同样先传版本文件，最后更新目录。[Nginx 配置](../deploy/frontend.nginx.conf)

## 复核独立发布

在 `frontend/` 执行 `npm test` 和 `npm run build`，在根目录执行 `mvn -f backend/pom.xml verify`。端到端验收使用 Windows、Edge、Python Playwright、Pillow、FFmpeg 和临时 MySQL；其中 MySQL 用于账号和音频业务。续播用例需要账号播放快照功能。

```sh
python -X utf8 effects/tests/independent_release.py
```

验收脚本以空静态目录模拟尚未上架插件的站点。生产页面开始续播后才独立构建和发布，输出真实请求、主站 SHA-256、播放位置、截图和帧间隔采样。本站音频经过 FFmpeg 与浏览器 HLS 管线，QQ 链路使用本地测试夹具。

WebGL 雨夜可在前端生产构建后单独复核。脚本使用 Edge 与 SwiftShader，账号、QQ 元数据和音频使用本地夹具。

```sh
python -X utf8 effects/tests/rain_window_browser.py
```
