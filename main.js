var CFG = require("./config.js");
var util = require("./util.js");
var sch = require("./scheduler.js");
var core = require("./core.js");

util.ensureDirs();
util.log("工学云自动化服务启动，iQOO / Android 16 / AutoX.js");
util.log("配置：签到 " + CFG.SCHEDULE.CHECKIN_TIME + "，日报 " + CFG.SCHEDULE.DAILY_TIME +
  "，周报 周" + CFG.SCHEDULE.WEEKLY_DAY + " " + CFG.SCHEDULE.WEEKLY_TIME +
  "，月报 月末 " + CFG.SCHEDULE.MONTHLY_TIME);
var jobEn = CFG.JOBS_ENABLED || {};
util.log("任务开关: checkin=" + (jobEn.checkin !== false) + " daily=" + (jobEn.daily !== false) +
  " weekly=" + (jobEn.weekly !== false) + " monthly=" + (jobEn.monthly !== false));
try { toast("工学云服务已启动"); } catch (e) {}

// 息屏保活：PARTIAL_WAKE_LOCK 只保持 CPU 运行，不点亮屏幕
var wakeLock = null;
function acquireLock() {
  if (!CFG.LOOP.WAKE_LOCK) return;
  try {
    var pm = context.getSystemService(java.lang.String("power"));
    // 正确顺序：PowerManager.newWakeLock(1, tag) 得到 WakeLock，再调 wakeLock.acquire()
    // 1 = PARTIAL_WAKE_LOCK
    wakeLock = pm.newWakeLock(1, java.lang.String("gxy-auto:loop"));
    wakeLock.acquire();
    util.log("已获取 CPU 唤醒锁（息屏可运行）");
  } catch (e) {
    util.log("获取唤醒锁失败（息屏可能被冻结）: " + e);
  }
}
function releaseLock() {
  try { if (wakeLock) { wakeLock.release(); wakeLock = null; util.log("已释放 CPU 唤醒锁"); } }
  catch (e) {}
}
acquireLock();

var lastMinuteKey = "";
// 失败冷却：任务失败后不再每分钟重试一次，避免反复进出 App
var cooldown = {};
var COOLDOWN_MS = (CFG.RETRY_COOLDOWN_MIN || 5) * 60000;

function tick() {
  var now = new Date();
  var minuteKey = sch.dateKey(now) + " " + now.getHours() + ":" + now.getMinutes();
  if (minuteKey === lastMinuteKey) return;
  lastMinuteKey = minuteKey;
  try {
    var state = sch.loadState();
    var due = sch.dueJobs(now, state);
    var jobs = [];
    for (var d = 0; d < due.length; d++) {
      if (cooldown[due[d]] && Date.now() < cooldown[due[d]]) {
        util.log("任务 " + due[d] + " 处于失败冷却期，跳过");
        continue;
      }
      jobs.push(due[d]);
    }
    if (jobs.length === 0) {
      var hb = CFG.LOOP.HEARTBEAT_MIN || 30;
      if (hb > 0 && now.getMinutes() % hb === 0) util.log("常驻运行中 " + minuteKey);
      return;
    }
    // 唤醒/解锁统一交给 core.runJob 里的 util.wake()，避免重复等待
    util.log("到点任务: " + jobs.join(", "));
    for (var i = 0; i < jobs.length; i++) {
      var ok = core.runJob(jobs[i], false);
      if (ok) {
        delete cooldown[jobs[i]];
      } else {
        cooldown[jobs[i]] = Date.now() + COOLDOWN_MS;
        util.log("任务 " + jobs[i] + " 本轮失败，进入 " + (CFG.RETRY_COOLDOWN_MIN || 5) + " 分钟冷却");
      }
    }
    // 回桌面统一在 core.runJob 结尾处理
  } catch (e) {
    util.log("主循环异常: " + e.message);
  }
}

if (CFG.LOOP.ENABLED) {
  var delay = CFG.LOOP.START_DELAY_SEC || 0;
  if (delay > 0) {
    util.log("启动延迟 " + delay + " 秒后执行首轮任务（可趁机息屏）");
    util.nap(delay * 1000);
  }
  tick();
  while (true) {
    tick();
    if (!util.nap(CFG.LOOP.INTERVAL_SEC * 1000)) break;
  }
  releaseLock();
  util.log("常驻循环结束（收到停止信号）");
} else {
  util.log("常驻循环已关闭，请使用 job-*.js 由系统定时任务触发");
}
