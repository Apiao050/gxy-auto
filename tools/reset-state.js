// 重置今日任务标记：把 state.json 里所有任务回退一个周期，让今天的任务可以重新触发
// 运行方式：AutoX 里直接运行本脚本（单次，非常驻）
var CFG = require("../config.js");
var util = require("../util.js");

function pad(n) { return n < 10 ? "0" + n : "" + n; }
function dateKey(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
function monthKey(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1); }
function weekKey(d) {
  var date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  var dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  var yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  var week = Math.ceil((((date.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return date.getUTCFullYear() + "-W" + pad(week);
}

function main() {
  util.ensureDirs();
  var path = CFG.PATHS.STATE;

  var state = {};
  try {
    var raw = files.read(path);
    if (raw) state = JSON.parse(raw);
  } catch (e) {
    util.log("读取 state 失败，按空状态处理: " + e);
  }
  util.log("重置前: " + JSON.stringify(state));

  // 备份原文件（带时间戳，不覆盖旧备份）
  var d0 = new Date();
  var stamp = "" + d0.getFullYear() + pad(d0.getMonth() + 1) + pad(d0.getDate()) +
              "-" + pad(d0.getHours()) + pad(d0.getMinutes()) + pad(d0.getSeconds());
  try {
    files.write(path + ".bak-" + stamp, JSON.stringify(state));
    util.log("已备份: " + path + ".bak-" + stamp);
  } catch (e) {
    util.log("备份失败（不影响重置）: " + e);
  }

  var now = new Date();
  var yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  var lastWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7);
  var lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);

  state.checkin = dateKey(yesterday);
  state.daily = dateKey(yesterday);
  state.weekly = weekKey(lastWeek);
  state.monthly = monthKey(lastMonth);

  try {
    files.write(path, JSON.stringify(state));
    util.log("重置后: " + JSON.stringify(state));
    util.log("今日签到/日报已可重新触发");
    try { toast("今日标记已重置，可重测"); } catch (e) {}
  } catch (e) {
    util.log("写入 state 失败: " + e);
    try { toast("重置失败，请看日志"); } catch (e2) {}
  }
}

try {
  main();
} catch (e) {
  util.log("reset-state 异常: " + e);
  try { toast("重置异常，请看日志"); } catch (e2) {}
}
