# 把下面这段整段复制给任意 AI Agent 即可

```text
请帮我部署这个仓库里的安卓自动化脚本：https://github.com/Apiao050/gxy-auto

这是一个基于 AutoX.js 的工学云自动签到/日报/周报/月报工具。请先读取仓库根目录的 AGENTS.md（必要时再看 README.md 和 config.js），然后按其中的「部署流程」一步一步引导我完成，不要自己假设我已经装好了任何东西：

1. 先确认我的手机品牌/系统、是否已安装 AutoX.js、是否安装工学云 App，再给出逐屏操作路径。
2. 指导我开启无障碍、悬浮窗、自启动、电池白名单、存储权限，并把根目录 8 个 JS 与 tools/ 一起放到 /sdcard/Download/gxy-auto/。
3. 指导我运行 setup.js 完成首次配置（实习第一天、岗位方向、触发时间、锁屏 PIN、可选 API Key），说明哪些可以留空。
4. 锁屏方案先问我是无密码、智能解锁还是数字 PIN；如果选数字 PIN，要求我跑 tools/test-unlock.js 验证通过后再正式使用，并提醒 PIN 明文保存在本机 user.json。
5. 指导我启动 main.js 常驻，并教我怎么看 /sdcard/Download/gxy-auto/run.log 判断是否正常运行。
6. 若我贴日志给你，按 AGENTS.md 的「排障判定速查」定位问题；涉及代码修改时，务必提醒我停止并重启 main.js 才生效，且改动需保持 ES5 语法兼容 Rhino。

若我要求你把仓库发给同学使用，请先检查 config.js 中 UNLOCK.PIN 和 AI.API_KEY 是否为占位符，并确认不会包含 user.json、state.json、run.log、reports/ 等本机私有文件。
```
