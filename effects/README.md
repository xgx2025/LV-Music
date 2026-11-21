# 官方播放氛围包

应用先发布支持 v1 的宿主和目录 API。每个效果版本独立构建，静态卷通过同源 `/player-effects/` 提供文件。参考 [Nginx 配置](../deploy/frontend.nginx.conf)、[数据库增量脚本](../backend/src/main/resources/db/008_player_effects.sql)和[宿主契约](../design/player-effects/SPEC.md)。

## 构建和上架

使用 Node.js 24、MySQL 8 客户端和一个新输出目录。以下命令在仓库根目录运行。维护工具读取 `EFFECTS_DATABASE`，使用 MySQL 客户端已有连接设置。可通过 `EFFECTS_LOGIN_PATH` 选择登录配置，或通过 `EFFECTS_DB_HOST`、`EFFECTS_DB_PORT`、`EFFECTS_DB_USER` 指定连接目标。

```sh
node effects/glass-refraction/build.mjs glass-package-1.0.0
node effects/release.mjs publish glass-package-1.0.0 /srv/lvdong/player-effects
```

`publish` 使用构建目录里的清单确定 ID 和版本。它校验 v1 清单、内置渲染器或模块导出、包内引用文件和场景的锁定依赖。上传目录与目标版本在同一文件系统，完整版本就位后才提交数据库发布状态。相同内容可重复执行。修改入口、图片或清单需要新版本号。静态文件就位后数据库写入失败，可以修复依赖并重试同一包。

## 回滚和下架

`allow` 的参数是这个作品允许被发现的完整版本列表。以下三条命令分别展示保留两个版本、回滚至 1.0.0 和下架整个作品。

```sh
node effects/release.mjs allow glass-refraction 1.0.0 1.1.0
node effects/release.mjs allow glass-refraction 1.0.0
node effects/release.mjs allow glass-refraction
```

版本列表在一个数据库事务中更新。仍在运行的实例继续使用已挂载的版本，下次启用重新选择兼容版本。整项下架后，打开设置重验目录会释放实例。浏览器仍可使用内置场景。

## 复核独立发布

在 `frontend/` 执行 `npm test` 和 `npm run build`，并在根目录执行 `mvn -f backend/pom.xml verify`。Windows 的端到端验收另需 MySQL 8 服务端和客户端、FFmpeg、Edge、Python Playwright 及 Pillow。续播用例需要账号播放快照功能。

```sh
python -X utf8 effects/tests/independent_release.py
```

脚本在 `target/` 下创建临时数据库、测试账号和音频，启动打包后的业务服务与生产前端。页面开始续播后才构建和上架插件。输出包含宿主 SHA-256、效果版本、HTTP 请求、播放位置、截图和帧间隔采样。本站音频通过 FFmpeg 和真实 HLS 管线送入浏览器。QQ 接口与音频使用测试夹具。
