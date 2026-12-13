# TimeKeeper 项目规则

TimeKeeper 是单屏会议计时器。主持操作和投屏共用页面，经典皮肤会显示历史记录。

## 运行与验证

- 直接用浏览器打开 `index.html`。保留 `file://` 离线运行能力，不引入构建步骤、远程资源或运行时依赖。
- 在仓库根目录运行 `bash tests/运行测试.sh`。修改界面、存储或手势后，按[测试说明](tests/测试说明.md)追加浏览器测试。

## 代码边界

- 使用原生 HTML、CSS 和普通 JavaScript 脚本。`index.html` 决定加载顺序，新增文件须在离线页面和公开站点验证。
- `src/Timer.js` 负责计时状态和会议估算，`src/Files.js` 负责议程解析与导出。两者还供 Node 测试直接加载。
- `src/app.js` 负责界面、快捷键及本地数据。保留 `timekeeper.v2` 和旧数据兼容性，勿因更改默认值覆盖已保存的偏好。
- 所有皮肤共用计时引擎。动效和手势不能决定换场或计时进度。进度条保持简洁，不加沿轨移动的装饰物。

## 发布与交接

- 每次发布前运行 `bash tests/运行测试.sh --release`，自动更新 JS、CSS 内容版本并执行完整测试。将 `index.html` 与资源变更一并提交。
- 公开仓库为 `guoqunabc/timekeeper`，GitHub Pages 从 `main` 根目录部署。发布前检查 `git remote -v`，不能假定 `origin` 指向公开仓库。
- [在线版](https://guoqunabc.github.io/timekeeper/)与[下载版](https://github.com/guoqunabc/timekeeper/releases/latest)分别由 Pages 构建和发布标签决定。核对两者的提交，不要仅凭版本名判断。
- 经用户确认后再推送或发版。部署后核对构建提交及公网内容，用独立浏览器环境验证首次访问和偏好恢复。
