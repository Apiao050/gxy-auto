# AGENTS.md — 工学云自动化脚本（给 AI Agent 的部署与维护手册）

本文件面向 AI Agent：当用户把本仓库链接或文件交给你，要求「帮我部署 / 配置 / 排查这个工学云自动签到与周月报脚本」时，按本文件执行。用户通常不熟悉 AutoX.js，请给出逐屏操作指引并依据 run.log 判断结果。

## 1. 项目是什么

基于 **AutoX.js（Android 无障碍自动化）** 的工学云（`com.smilingmobile.practice`）定时执行器，在手机上常驻运行，按时完成：

| 任务 | 默认触发 | 窗口 | 完成标记 |
|---|---|---|---|
| checkin 签到 | 每天 07:30 | 120 分钟 | `YYYY-MM-DD` |
| daily 日报 | 每天 17:00 | 180 分钟 | `YYYY-MM-DD` |
| weekly 周报 | 每周五 17:00 | 180 分钟 | `YYYY-Www` |
| monthly 月报 | 每月最后 3 天 17:00 | 240 分钟 | `YYYY-MM` |

四项默认全部静默开启，到点自动执行，无需手动触发。

内容来源：**本地模板池 60/30/40 句 + 洗牌袋轮转**，完全离线可用；可选填 DeepSeek API Key 切换为 AI 生成，调用失败自动降级回模板池。标题按实习起始日推算为「第N天 / 第N周 / 第N月」。

## 2. 仓库结构

根目录 8 个 JS 是运行体，**必须保持同级目录**（模块间用 `require("./xxx.js")`），一起放到手机 `/sdcard/Download/gxy-auto/`：

| 文件 | 职责 |
|---|---|
| `main.js` | 常驻入口：启动 toast、PARTIAL_WAKE_LOCK、60 秒轮询、失败冷却、心跳日志 |
| `config.js` | 默认配置 + 启动时合并 `user.json` 覆盖（个人参数不入库） |
| `scheduler.js` | 周期判定、窗口判定、`state.json` 读写与读回校验 |
| `core.js` | 任务编排、标题推算、内容生成、重试、结束回桌面 |
| `actions.js` | 工学云 UI 导航、签到、填表、提交与严格回执判定 |
| `util.js` | 日志、目录、点击、解锁（上滑 + PIN 自动输入）、回桌面 |
| `ai-content.js` | 模板池、洗牌袋、可选 DeepSeek HTTP 调用 |
| `setup.js` | 首次配置向导，生成 `user.json`（个人配置，被 .gitignore 忽略） |

`tools/` 是排障与单次脚本，**不参与常驻运行**，仅在诊断时运行：

| 文件 | 用途 |
|---|---|
| `tools/inspect.js` | 全量无障碍节点 dump |
| `tools/lock-dump.js` | 锁屏 PIN 键盘节点采集 |
| `tools/test-unlock.js` | 单独测试解锁，不启动工学云任务 |
| `tools/probe-input.js` | 输入框长度/滚动探测 |
| `tools/probe-editor.js` | 新增页按钮与节点采集 |
| `tools/job-*.js` | 单次强制任务（忽略时间窗口，用于补交） |
| `tools/reset-*.js` | 回退完成标记，用于重测 |

## 3. 部署流程（引导用户逐步完成）

1. 安装 **AutoX.js**（安卓端），并授予：无障碍服务、悬浮窗、自启动、电池 optimization 白名单、通知权限、存储权限。
2. 把本仓库根目录 8 个 JS + `tools/` 复制到手机 `/sdcard/Download/gxy-auto/`（保持目录结构）。
3. 在 AutoX 中导入并运行 `setup.js`，按提示确认：实习第一天、岗位方向、各任务时间、锁屏 PIN、API Key（可留空）。生成 `user.json`。
4. 若设置了锁屏数字 PIN：先运行 `tools/test-unlock.js`，按提示熄屏，等待 run.log 出现 `解锁测试结果: 成功`。失败则建议改用无密码或智能解锁。
5. 运行 `main.js` 并保持常驻。日志开头应出现 `配置：签到 ...，日报 ...，周报 ...，月报 ...`，据此确认加载了新配置。
6. **重要**：AutoX 的 `require` 把模块加载进 Rhino 内存，修改磁盘 JS 后**必须停止并重启 main.js** 才会生效。每次指引用户更新代码后都要提醒重启。

日志位置：`/sdcard/Download/gxy-auto/run.log`；本地报告副本：`/sdcard/Download/gxy-auto/reports/`；完成标记：`/sdcard/Download/gxy-auto/state.json`。

## 4. 已验证的真实 UI 基线（iQOO / vivo OriginOS / Android 16，1260×2800）

界面元素主要在工学云 `com.smilingmobile.practice.MainActivity`。代码尽量按文本/面积/相对位置自适应，不硬编码绝对坐标，但以下事实是多次真机日志确认的：

- **签到页**：无 TextView 按钮；真实按钮是 `android.view.View`，`contentDescription="签到\nHH:MM"`，`clickable=true`，约 `470,2498,773,2800`。签到前必须确认处于签到页（`isSignPage()`），仅点一次。
- **报告导航链**：首页九宫格入口 → 列表页 → 右上角 `+` → 新增页 → 标题框 + 正文框 → 提交。
- **首页判定**：强标记 `实习计划/实习岗位`；弱标记需 ≥2 命中（单独的「签到」「日报」会与签到页/列表页冲突）。
- **草稿提示**：进入新增页时可能弹「检测到草稿」，点「取消」从空白表单开始。
- **长文本填写**：点击内容框后页面会进入全屏编辑状态，EditText 数量从 2 变 1、原始序号全变。旧代码按固定 `idx` 读回会误判空并清掉内容；现按**面积最大=正文、最小=标题**每次重新定位，并按内容匹配校验。
- **提交按钮**：新增页顶部右侧按钮 `986,160,1210,254` 的 text/desc/id 全为空，文字匹配会点错。现用 `findTopRightSubmitButton()` 按「顶部 15% 高度 + 右侧 30% 宽度 + clickable」定位兜底。
- **成功判定**：必须捕获成功弹窗/toast/页面文字，或输入框消失（离开编辑页）；等待超时且仍在编辑页必须返回 false，**不允许判成功**。
- **锁屏**：vivo 数字键盘对无障碍完全可读，数字键 `VivoPinkey0..9`（`clickable=true`），无「确定」键，输满自动校验，左下「取消」用于清空。其他 ROM 不保证可读；图案/混合密码不支持。

## 5. 排障判定速查（看 run.log）

| 现象 | 原因与处理 |
|---|---|
| 只有一行「开始运行」 | 启动延迟 20 秒或无障碍未生效；检查 AutoX 无障碍是否开启 |
| `等待解锁超时，本轮放弃` | PIN 未配置或错误；先跑 `tools/test-unlock.js`；改 PIN 后同步改 `user.json` |
| `填写失败 len=0 / 目标 xxx` | 页面滚动/全屏编辑导致序号变化；确认 `actions.js` 含 `freshFields/pickField/fillField` |
| `命中文本控件` 后无回执、仍在编辑页 | 命中了假按钮；确认 `findTopRightSubmitButton` 生效 |
| `已记录完成标记` 但 App 里没提交 | 假成功 bug；用 `tools/reset-weekly.js` 或 `tools/reset-state.js` 回退标记后补交 |
| `getWakeLock` / 息屏冻结 | 需给 AutoX 加电池白名单与自启动；`LOOP.WAKE_LOCK` 已持有 PARTIAL_WAKE_LOCK |
| 每日重复执行 | `state.json` 写入失败；检查 `/sdcard/Download/gxy-auto` 目录权限 |

## 6. 隐私与安全

- 本仓库**不得提交** `user.json`、`state.json`、`run.log`、`bag-*.json`、`reports/`、`*.txt`（已在 `.gitignore`）。
- `user.json` 含明文锁屏 PIN 与可选 API Key，只留在用户手机本地。
- 脚本不收集、不存储工学云账号密码。
- 分享给别人时清空 `config.js` 中 `UNLOCK.PIN` 与 `AI.API_KEY`，保持占位符。

## 7. 验证清单（修改代码后）

1. `node --check` 校验所有 JS 语法（Rhino 兼容 ES5 写法，勿用 let/const/箭头函数/模板字符串）。
2. 真机：停止并重启 `main.js`，确认 run.log 的配置行是最新的。
3. 单次补交用 `tools/job-daily.js` / `tools/job-weekly.js` 等 `force=true` 脚本，不消费时间窗口。
4. 成功标准：run.log 出现 `已点击提交按钮` + 成功回执 + `已记录完成标记`，且 App 列表页能看到对应记录。
