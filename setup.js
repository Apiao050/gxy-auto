// 工学云自动化 - 首次配置向导（AutoX.js 运行）
// 只写 /sdcard/Download/gxy-auto/user.json，不改任何代码文件。
// 之后 main.js / tools/* 会自动加载 user.json 覆盖 config.js 默认值。
var CFG = require("./config.js");
var util = require("./util.js");

util.ensureDirs();
util.log("====== 首次配置向导 setup.js ======");
try { toast("工学云配置向导：逐项确认，取消则保留默认值"); } catch (e) {}

function ask(title, msg, def) {
  var v = null;
  try {
    v = dialogs.input(title, msg, def);
  } catch (e) {
    util.log("输入框异常，保留默认: " + title + " (" + e.message + ")");
    return def;
  }
  if (v === null || v === undefined || String(v).length === 0) return def;
  return String(v).trim();
}
function validTime(s, def) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(s) ? s : def;
}
function validDate(s, def) {
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : def;
}

var startDate = validDate(
  ask("实习第一天", "用于推算标题「第N天 / 第N周 / 第N月」，格式 YYYY-MM-DD", CFG.REPORT.TITLE_START_DATE),
  CFG.REPORT.TITLE_START_DATE
);
var role = ask("岗位方向", "用于生成报告内容，可写你的实际岗位", CFG.REPORT.ROLE);
var checkinTime = validTime(
  ask("签到时间", "HH:MM，默认 07:30", CFG.SCHEDULE.CHECKIN_TIME),
  CFG.SCHEDULE.CHECKIN_TIME
);
var dailyTime = validTime(
  ask("日报时间", "HH:MM，默认 17:00", CFG.SCHEDULE.DAILY_TIME),
  CFG.SCHEDULE.DAILY_TIME
);
var weeklyDayRaw = ask("周报星期", "1=周一 ... 5=周五 ... 7=周日，默认 5", "" + CFG.SCHEDULE.WEEKLY_DAY);
var weeklyDay = parseInt(weeklyDayRaw, 10);
if (isNaN(weeklyDay) || weeklyDay < 1 || weeklyDay > 7) weeklyDay = CFG.SCHEDULE.WEEKLY_DAY;
var weeklyTime = validTime(
  ask("周报时间", "HH:MM，默认 17:00", CFG.SCHEDULE.WEEKLY_TIME),
  CFG.SCHEDULE.WEEKLY_TIME
);
var monthlyTime = validTime(
  ask("月报时间", "HH:MM，默认 17:00", CFG.SCHEDULE.MONTHLY_TIME),
  CFG.SCHEDULE.MONTHLY_TIME
);
var pin = ask("锁屏数字 PIN", "留空表示不自动输 PIN（建议无密码或智能解锁）。填写后务必先跑 tools/test-unlock.js 验证", "");
if (!/^\d{4,8}$/.test(pin)) pin = "";
var apiKey = ask("DeepSeek API Key", "留空则使用本地模板池生成内容（完全离线可用）", "");

var user = {
  REPORT: {
    TITLE_START_DATE: startDate,
    ROLE: role
  },
  SCHEDULE: {
    CHECKIN_TIME: checkinTime,
    DAILY_TIME: dailyTime,
    WEEKLY_DAY: weeklyDay,
    WEEKLY_TIME: weeklyTime,
    MONTHLY_TIME: monthlyTime
  },
  UNLOCK: {
    PIN: pin
  }
};
if (apiKey && apiKey.indexOf("在这里填") < 0) {
  user.AI = { API_KEY: apiKey, ENABLED: true };
}

var path = CFG.PATHS.ROOT + "/user.json";
var text = JSON.stringify(user, null, 2);
try {
  util.ensureDirs();
  files.write(path, text);
  var back = files.read(path);
  if (String(back).replace(/\s/g, "") !== text.replace(/\s/g, "")) {
    util.log("user.json 写入校验失败，请检查存储权限");
    try { toast("配置写入失败，请检查存储权限"); } catch (e2) {}
  } else {
    util.log("配置已保存: " + path);
    util.log("生效配置: 起始日=" + startDate + " | 岗位=" + role);
    util.log("触发时间: 签到 " + checkinTime + " / 日报 " + dailyTime +
      " / 周报 周" + weeklyDay + " " + weeklyTime + " / 月报 月末 " + monthlyTime);
    util.log("PIN 自动输入: " + (pin ? "已配置（先跑 tools/test-unlock.js 验证）" : "未启用"));
    util.log("内容来源: " + (user.AI ? "DeepSeek API" : "本地模板池（60句洗牌袋，离线）"));
    try { toast("配置完成，可启动 main.js"); } catch (e3) {}
  }
} catch (e) {
  util.log("配置写入异常: " + e.message);
}
util.log("====== setup.js 结束 ======");
