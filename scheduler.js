var CFG = require("./config.js");
var util = require("./util.js");

var JOB_CODES = ["checkin", "daily", "weekly", "monthly"];

function pad(n) { return n < 10 ? "0" + n : "" + n; }
function dateKey(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }

function weekKey(d) {
  var date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  var dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  var yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  var week = Math.ceil((((date.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return date.getUTCFullYear() + "-W" + pad(week);
}

function monthKey(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1); }
function periodKey(job, d) {
  if (job === "checkin" || job === "daily") return dateKey(d);
  if (job === "weekly") return weekKey(d);
  return monthKey(d);
}

function minutesOf(day) {
  var p = day.split(":");
  return parseInt(p[0], 10) * 60 + parseInt(p[1], 10);
}

function inWindow(day, winMin, now) {
  var cur = now.getHours() * 60 + now.getMinutes();
  var start = minutesOf(day);
  return cur >= start && cur <= start + winMin;
}

function isLastDays(d, n) {
  var last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  return d.getDate() >= last - n + 1;
}

function loadState() {
  try {
    var raw = files.read(CFG.PATHS.STATE);
    return JSON.parse(raw);
  } catch (e) { return {}; }
}

function saveState(state) {
  var text = JSON.stringify(state);
  try {
    var w = files.write(CFG.PATHS.STATE, text);
    if (w === false) {
      util.log("保存状态失败: files.write 返回 false");
      try { files.write(CFG.PATHS.STATE, text); } catch (e1) {}
    }
  } catch (e) { util.log("保存状态失败: " + e.message); }
  // 读回校验：state 没写成功会导致已完成任务每分钟重复执行
  try {
    var back = files.read(CFG.PATHS.STATE);
    if (String(back).replace(/\s/g, "") !== text.replace(/\s/g, "")) {
      util.log("状态读回不一致（重复执行风险）: " + back);
    }
  } catch (e2) { util.log("状态读回失败: " + e2); }
}

function isDue(job, now, state) {
  var s = CFG.SCHEDULE;
  if (job === "checkin") {
    if (!inWindow(s.CHECKIN_TIME, s.CHECKIN_WINDOW_MIN, now)) return false;
  } else if (job === "daily") {
    if (!inWindow(s.DAILY_TIME, s.DAILY_WINDOW_MIN, now)) return false;
  } else if (job === "weekly") {
    if (now.getDay() !== s.WEEKLY_DAY) return false;
    if (!inWindow(s.WEEKLY_TIME, s.WEEKLY_WINDOW_MIN, now)) return false;
  } else if (job === "monthly") {
    if (!isLastDays(now, s.MONTHLY_LAST_N_DAYS)) return false;
    if (!inWindow(s.MONTHLY_TIME, s.MONTHLY_WINDOW_MIN, now)) return false;
  } else { return false; }
  return state[job] !== periodKey(job, now);
}

function dueJobs(now, state) {
  var jobs = [];
  var enabled = CFG.JOBS_ENABLED || {};
  for (var i = 0; i < JOB_CODES.length; i++) {
    var j = JOB_CODES[i];
    if (enabled[j] === false) continue;
    if (isDue(j, now, state)) jobs.push(j);
  }
  return jobs;
}

function markDone(job, now, state) {
  state[job] = periodKey(job, now);
  saveState(state);
  util.log("已记录完成标记: " + job + " = " + state[job]);
}

module.exports = {
  loadState: loadState, saveState: saveState, dueJobs: dueJobs,
  isDue: isDue, markDone: markDone, dateKey: dateKey,
  weekKey: weekKey, monthKey: monthKey, periodKey: periodKey
};
