var CFG = require("./config.js");
var util = require("./util.js");
var sch = require("./scheduler.js");
var ai = require("./ai-content.js");
var act = require("./actions.js");

var CN_NUM = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九"];

function cnNum(n) {
  if (n <= 0) return "" + n;
  if (n < 10) return CN_NUM[n];
  if (n === 10) return "十";
  if (n < 20) return "十" + CN_NUM[n - 10];
  if (n < 100) {
    var t = Math.floor(n / 10);
    var o = n % 10;
    return CN_NUM[t] + "十" + (o > 0 ? CN_NUM[o] : "");
  }
  return "" + n;
}

function parseYMD(s) {
  var p = String(s || "").split("-");
  if (p.length !== 3) return null;
  return new Date(parseInt(p[0], 10), parseInt(p[1], 10) - 1, parseInt(p[2], 10));
}

function buildReportTitle(job, now) {
  var start = parseYMD(CFG.REPORT.TITLE_START_DATE);
  if (!start) {
    var prefix = (CFG.REPORT.TITLE_PREFIX && CFG.REPORT.TITLE_PREFIX[job]) || "实习报告";
    return prefix + " " + sch.dateKey(now);
  }
  var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  var dayNo = Math.floor((today.getTime() - start.getTime()) / 86400000) + 1;
  if (dayNo < 1) dayNo = 1;
  if (job === "daily") return "第" + cnNum(dayNo) + "天";
  if (job === "weekly") return "第" + cnNum(Math.floor((dayNo - 1) / 7) + 1) + "周";
  var monNo = (now.getFullYear() - start.getFullYear()) * 12 + (now.getMonth() - start.getMonth()) + 1;
  if (monNo < 1) monNo = 1;
  return "第" + cnNum(monNo) + "月";
}

function runJob(job, force) {
  util.ensureDirs();
  // 未解锁时绝不进入重试循环：锁屏态下无障碍读到的是锁屏窗口，
  // 所有点击都会落空却被判成功，是之前「假成功」的根源
  if (!util.wake()) {
    util.log("屏幕未解锁，跳过本轮任务: " + job + "（不标记完成，下轮重试）");
    return false;
  }
  var now = new Date();
  var state = sch.loadState();

  if (!force && !sch.isDue(job, now, state)) {
    util.log("任务 " + job + " 当前不在触发窗口，或本期已完成，跳过");
    return false;
  }

  util.log("====== 开始任务: " + job + " / " + sch.dateKey(now) + " ======");

  var content = null;
  var reportTitle = "";
  if (job !== "checkin") {
    try {
      var ctx = { date: sch.dateKey(now), type: job };
      var generated = ai.generate(job, ctx);
      content = generated.content;
      reportTitle = buildReportTitle(job, now);
      util.log("报告标题: " + reportTitle);
      // 本地落盘副本只是备份，失败不能影响提交
      try {
        util.ensureDirs();
        var reportPath = CFG.PATHS.REPORT_DIR + "/" + job + "-" + sch.dateKey(now) + ".txt";
        files.write(reportPath, generated.content);
        util.log("报告已落盘: " + reportPath + " (" + generated.source + ")");
      } catch (e2) {
        util.log("本地副本写入失败（不影响提交）: " + e2.message);
      }
    } catch (e) {
      util.log("生成报告失败: " + e.message);
      content = null;
    }
  }

  var ok = false;
  for (var i = 0; i < CFG.RETRY.TIMES; i++) {
    try {
      if (job === "checkin") {
        ok = act.doCheckin();
      } else {
        if (!content) throw new Error("报告内容为空，无法提交");
        ok = act.doReport(job, content, reportTitle);
      }
      if (ok) break;
    } catch (e) {
      util.log("第 " + (i + 1) + " 次尝试失败: " + e.message);
    }
    if (i < CFG.RETRY.TIMES - 1) util.nap(CFG.RETRY.DELAYS[i]);
  }

  if (ok) {
    sch.markDone(job, now, state);
    util.log("任务成功完成: " + job);
  } else {
    util.log("任务最终失败: " + job + "，将在下一窗口重试");
  }
  util.log("====== 结束任务: " + job + " ======");
  // 统一收尾：无论 main 常驻还是 job-*.js 单次脚本，任务结束都返回手机桌面
  if (CFG.GO_DESKTOP_AFTER_JOBS) {
    if (util.goDesktop()) util.log("任务结束，已返回手机桌面");
  }
  return ok;
}

module.exports = { runJob: runJob, buildReportTitle: buildReportTitle, cnNum: cnNum };
