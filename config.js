// 工学云自动化脚本 - 全局配置
// 只需修改本文件，其他脚本无需改动

var CFG = {
  APP: {
    NAME: "工学云",
    PKG: "com.smilingmobile.practice", // 已从 ui-dump 采集确认
    LAUNCH_WAIT: 3500
  },
  PATHS: {
    ROOT: "/sdcard/Download/gxy-auto",
    STATE: "/sdcard/Download/gxy-auto/state.json",
    LOG: "/sdcard/Download/gxy-auto/run.log",
    REPORT_DIR: "/sdcard/Download/gxy-auto/reports",
    UI_DUMP: "/sdcard/Download/gxy-auto/ui-dump.txt"
  },
  SCHEDULE: {
    CHECKIN_TIME: "07:30", CHECKIN_WINDOW_MIN: 120,
    // 日报：下午 17:00 起 180 分钟窗口（不必等到晚上）
    DAILY_TIME: "17:00", DAILY_WINDOW_MIN: 180,
    // 周报：每周五 17:00 起 180 分钟
    WEEKLY_DAY: 5, WEEKLY_TIME: "17:00", WEEKLY_WINDOW_MIN: 180,
    // 月报：每月最后 3 天 17:00 起 240 分钟
    MONTHLY_TIME: "17:00", MONTHLY_WINDOW_MIN: 240, MONTHLY_LAST_N_DAYS: 3
  },
  LOOP: {
    ENABLED: true,
    INTERVAL_SEC: 60,
    WAKE_DEVICE: true,
    // 息屏保活：持有 PARTIAL_WAKE_LOCK 让 CPU 在息屏时继续跑轮询（屏幕仍熄灭）
    WAKE_LOCK: true,
    // 心跳日志周期（分钟）：测试息屏运行时改成 1，观察 run.log 是否持续写入
    HEARTBEAT_MIN: 30,
    // 启动后延迟多少秒再执行首轮任务：测试息屏时设 20，留出按电源键息屏的时间
    START_DELAY_SEC: 20
  },
  // 锁屏/解锁：脚本执行前必须先解锁，否则无障碍读到的是锁屏窗口，
  // 所有 selector 与坐标点击都会落空（日志表现为「签到坐标兜底点击」+「未找到首页标记」）
  UNLOCK: {
    SWIPE: true,        // 点亮后从下往上滑（系统默认上滑解锁）
    MAX_TRIES: 10,      // 最多尝试上滑次数（参数每次轮换：500~1300ms 不同速度与距离）
    WAIT_SEC: 45,       // 等待解锁最长秒数（含用户手动解锁），超时放弃本轮，不盲目点击
    // 锁屏数字 PIN 自动输入：开启密码锁屏后把密码填在这里（字符串，如 "123456"）。
    // 检测到锁屏数字键盘时会自动点按对应数字，输满后系统自动校验。
    // 留空则保持原行为（只上滑，遇到密码界面等超时跳过）。注意：此处为明文。
    PIN: "",
    PIN_MAX_TRIES: 2    // PIN 尝试次数上限，避免多次输错触发系统锁死
  },
  // 每轮任务跑完后回到手机桌面，给用户明确的结束信号
  GO_DESKTOP_AFTER_JOBS: true,
  // 任务失败后的冷却分钟数，避免窗口内每分钟重试一次、反复进出 App
  RETRY_COOLDOWN_MIN: 10,
  // 各任务开关：全部静默开启，到各自窗口自动执行（无需手动运行脚本）
  // 签到 07:30 / 日报 17:00 / 周报 周五 17:00 / 月报 月末最后3天 17:00
  JOBS_ENABLED: { checkin: true, daily: true, weekly: true, monthly: true },
  AI: {
    ENABLED: true,
    ENDPOINT: "https://api.deepseek.com/v1/chat/completions",
    MODEL: "deepseek-chat",
    API_KEY: "sk-在这里填你的密钥",
    TEMPERATURE: 0.85
  },
  REPORT: {
    TARGET_CHARS: { daily: 70, weekly: 500, monthly: 1500 },
    ROLE: "计算机与Web开发方向实习生",
    // 实习第一天（对应「第一天」）。标题按此日期自动推算「第N天 / 第N周 / 第N月」
    TITLE_START_DATE: "2026-12-14",
    TITLE_PREFIX: { daily: "实习日报", weekly: "实习周报", monthly: "实习月报" },
    SAVE_COPY: true
  },
  UI: {
    // 签到页底部黄色圆形按钮，文字为「签到」（可能附带时间），点击它完成签到
    CHECKIN_BUTTON: "签到",
    CHECKIN_EXCLUDE: ["规则", "备注", "记录"],
    // 首页九宫格里的「签到」图标（ImageView desc=签到）；后两个是旧版首页打卡区的兜底
    CHECKIN_ENTRY_LABELS: ["签到", "下班", "上班"],
    CHECKIN_LABELS: ["签到", "打卡", "立即签到", "学生签到", "日常签到"],
    CHECKIN_SUCCESS: ["签到成功", "已签到", "打卡成功", "签到完成"],
    NAV: {
      daily: ["日报", "填写日报", "写日报", "新增日报"],
      weekly: ["周报", "填写周报", "写周报", "新增周报"],
      monthly: ["月报", "填写月报", "写月报", "新增月报"]
    },
    // 首页九宫格独有标记（强判定：存在任意一个即认定在首页）
    HOME_STRONG_MARKERS: ["实习计划", "实习岗位"],
    // 弱标记：单个会误判（「签到」在签到页标题出现、「日报」在列表页标题出现），
    // 必须同时命中 ≥2 个才算首页
    HOME_MARKERS: ["签到", "双选", "日报", "周报", "月报", "全部"],
    // 列表页右上角「+」按钮：按 text/desc 匹配，含这些词的要排除
    REPORT_ADD: ["新增", "添加", "新建", "+"],
    REPORT_ADD_EXCLUDE: ["添加链接", "添加图片", "添加附件"],
    INPUT_HINTS: ["请输入", "内容", "正文", "总结", "工作内容"],
    SUBMIT_LABELS: ["提交", "保存", "发布", "确认提交", "确认发布"],
    SUBMIT_SUCCESS: ["提交成功", "保存成功", "发布成功", "操作成功", "已提交过", "无需重复提交", "提交完成", "已提交"],
    // 进入新增页时若弹出「检测到草稿」提示框，点它关闭（不打开旧草稿，从空白表单重新填）
    DRAFT_DIALOG_HINTS: ["草稿"],
    DRAFT_DIALOG_CANCEL: ["取消"],
    DRAFT_DIALOG_OK: ["确定"],
    // 坐标兜底，格式 {x: 540, y: 1200}；不用则保持 null
    COORDS: { checkin: null, daily: null, weekly: null, monthly: null, submit: null }
  },
  RETRY: { TIMES: 3, DELAYS: [1500, 4000, 8000] },
  HUMANIZE: { MIN_MS: 250, MAX_MS: 1100 },
  DEBUG: true
};

// ============ 可选个人配置覆盖 ============
// setup.js 将个人参数写入 /sdcard/Download/gxy-auto/user.json，
// 本段在加载时安全合并。这样更新代码不会覆盖个人配置，
// 个人 PIN / 起始日期 / API Key 也不需要写进本文件（避免提交到 git）。
function mergeOverride(dst, src) {
  if (!src || typeof src !== "object") return;
  for (var k in src) {
    if (!Object.prototype.hasOwnProperty.call(src, k)) continue;
    var v = src[k];
    if (v && typeof v === "object" && dst[k] && typeof dst[k] === "object") {
      mergeOverride(dst[k], v);
    } else if (v !== null && v !== undefined && v !== "") {
      dst[k] = v;
    }
  }
}
try {
  if (typeof files !== "undefined") {
    var _userRaw = files.read(CFG.PATHS.ROOT + "/user.json");
    if (_userRaw) mergeOverride(CFG, JSON.parse(_userRaw));
  }
} catch (e) {}
module.exports = CFG;
