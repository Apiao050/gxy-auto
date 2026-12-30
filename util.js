var CFG = require("./config.js");

var resolved = false;

function scriptDir() {
  try {
    var p = engines.myEngine().getSource();
    var i = p.lastIndexOf("/");
    return i > 0 ? p.substring(0, i) : "";
  } catch (e) { return ""; }
}

function canWrite(dir) {
  var probe = dir + "/.probe";
  try {
    var f = open(probe, "w");
    f.write("ok");
    f.flush();
    f.close();
    try { files.remove(probe); } catch (e) {}
    return true;
  } catch (e) { return false; }
}

function resolvePaths() {
  if (resolved) return;
  resolved = true;
  var candidates = [CFG.PATHS.ROOT, "/sdcard/Download/gxy-auto"];
  var sd = scriptDir();
  if (sd) candidates.push(sd + "/gxy-auto-data");
  for (var i = 0; i < candidates.length; i++) {
    var root = candidates[i];
    try {
      if (!files.exists(root)) {
        try { files.createDirs(root); } catch (e) { files.createDir(root); }
      }
    } catch (e) { continue; }
    if (!canWrite(root)) continue;
    CFG.PATHS.ROOT = root;
    CFG.PATHS.STATE = root + "/state.json";
    CFG.PATHS.LOG = root + "/run.log";
    CFG.PATHS.REPORT_DIR = root + "/reports";
    CFG.PATHS.UI_DUMP = root + "/ui-dump.txt";
    try { console.log("[paths] 可写目录: " + root); } catch (e) {}
    return;
  }
  try { console.log("[paths] 未找到可写目录，仅使用日志界面输出"); } catch (e) {}
}

function log(msg) {
  resolvePaths();
  var d = new Date();
  var ts = d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate() +
    " " + d.getHours() + ":" + d.getMinutes() + ":" + d.getSeconds();
  var line = "[" + ts + "] " + msg;
  try { console.log(line); } catch (e) {}
  try { files.append(CFG.PATHS.LOG, line + "\n"); } catch (e) {}
}

function ensureDir(dir) {
  try { if (files.exists(dir)) return true; } catch (e) {}
  try { files.createDirs(dir); } catch (e) {}
  try { if (files.exists(dir)) return true; } catch (e) {}
  try { files.createDir(dir); } catch (e) {}
  try { if (files.exists(dir)) return true; } catch (e) {}
  try {
    var jf = new java.io.File(dir);
    if (!jf.exists()) jf.mkdirs();
    if (jf.exists()) return true;
  } catch (e) {}
  try { return !!files.exists(dir); } catch (e) { return false; }
}

function ensureDirs() {
  resolvePaths();
  var paths = [CFG.PATHS.ROOT, CFG.PATHS.REPORT_DIR];
  for (var i = 0; i < paths.length; i++) {
    var ok = ensureDir(paths[i]);
    try { console.log("[dirs] " + paths[i] + " => " + (ok ? "OK" : "创建失败")); } catch (e) {}
  }
}

var stopped = false;

function isStopped() { return stopped; }

function nap(ms) {
  if (stopped) return false;
  try { sleep(ms); return true; }
  catch (e) {
    // AutoX 点「停止脚本」会对脚本线程发 interrupt，sleep() 抛异常即视为停止信号。
    // 绝不能再用 java.lang.Thread.sleep 兜底——那不受 AutoX 中断控制，脚本会关不掉。
    stopped = true;
    try { console.log("[nap] 收到停止信号，退出循环"); } catch (e2) {}
    return false;
  }
}

function sleepRandom() {
  var d = CFG.HUMANIZE.MIN_MS + Math.random() * (CFG.HUMANIZE.MAX_MS - CFG.HUMANIZE.MIN_MS);
  nap(Math.floor(d));
}

function safe(fn, fallback) {
  try { var v = fn(); return v === null || typeof v === "undefined" ? fallback : v; }
  catch (e) { return fallback; }
}

// KeyguardManager 判断锁屏。读不到就返回 false（不阻塞后续操作）
function isKeyguardLocked() {
  try {
    var km = context.getSystemService(java.lang.String("keyguard"));
    return !!km.isKeyguardLocked();
  } catch (e) { return false; }
}

// 上滑解锁单次动作：参数按序号轮换。
// 之前 300ms 太快，系统把上滑当成短滑/惯性只走一小截就回弹，这里放慢时长、拉大距离并多组参数轮换重试。
function swipeUnlockOnce(n) {
  var wd = 1260, ht = 2800;
  try { wd = device.width; ht = device.height; } catch (e) {}
  var x = Math.floor(wd / 2);
  var y1 = Math.floor(ht * (0.90 + (n % 2) * 0.04));      // 0.90H / 0.94H
  var y2 = Math.floor(ht * (0.12 - (n % 3) * 0.03));      // 0.12H / 0.09H / 0.06H
  var dur = [500, 800, 1100, 650, 950, 1300][(n - 1) % 6]; // 500ms~1300ms 轮换
  try { swipe(x, y1, x, y2, dur); return { used: "swipe", x: x, y1: y1, y2: y2, dur: dur }; }
  catch (e) {
    try { gesture(dur, [x, y1], [x, y2]); return { used: "gesture", x: x, y1: y1, y2: y2, dur: dur }; }
    catch (e2) { return null; }
  }
}

// 锁屏 PIN 键盘检测（vivo：text/desc 为数字 "0"~"9"）
function isPinKeypadVisible() {
  var has1 = safe(function () { return text("1").findOnce(); }, null);
  var has0 = safe(function () { return text("0").findOnce(); }, null);
  var has5 = safe(function () { return text("5").findOnce(); }, null);
  return !!(has1 && has0 && has5);
}

// 点按锁屏键盘上的一个数字键；优先用控件 bounds 中心点击，失败则尝试 desc 匹配
function tapPinKey(d) {
  var w = safe(function () { return text(d).findOnce(); }, null);
  if (!w) w = safe(function () { return desc(d).findOnce(); }, null);
  if (!w) return false;
  var b = safe(function () { return w.bounds(); }, null);
  if (b) {
    click(Math.floor((b.left + b.right) / 2), Math.floor((b.top + b.bottom) / 2));
    return true;
  }
  try { return !!w.click(); } catch (e) { return false; }
}

// 自动输入锁屏 PIN。vivo 输满位数后自动校验，无需点「确定」。
function inputPin(pin) {
  for (var i = 0; i < pin.length; i++) {
    var d = pin.charAt(i);
    if (!tapPinKey(d)) {
      log("PIN 输入失败：找不到数字键 " + d);
      return false;
    }
    if (!nap(280)) return false;
  }
  // 等系统校验，给足动画时间
  if (!nap(1500)) return false;
  return !isKeyguardLocked();
}

// 清空已输入的数字：点锁屏键盘左下角「取消」，退回滑动锁屏界面
function clearPinInput() {
  var c = safe(function () { return text("取消").findOnce(); }, null);
  if (!c) c = safe(function () { return desc("取消").findOnce(); }, null);
  if (!c) return false;
  var b = safe(function () { return c.bounds(); }, null);
  if (b) {
    click(Math.floor((b.left + b.right) / 2), Math.floor((b.top + b.bottom) / 2));
    return true;
  }
  try { return !!c.click(); } catch (e) { return false; }
}

// 点亮屏幕并确保已解锁；返回 true 才允许开始无障碍操作
function ensureUnlocked(timeoutMs) {
  var cfg = CFG.UNLOCK || {};
  var wait = timeoutMs || ((cfg.WAIT_SEC || 45) * 1000);
  var maxTries = cfg.MAX_TRIES || 10;
  var swipeOn = cfg.SWIPE !== false;
  var pin = String(cfg.PIN || "");
  var pinMax = cfg.PIN_MAX_TRIES || 2;
  try { device.wakeUpIfNeeded(); } catch (e) {}
  if (!isKeyguardLocked()) return true;

  log("检测到锁屏，开始解锁（最多 " + maxTries + " 次上滑" + (pin ? "，已配置 PIN 自动输入" : "") + "，等待手动解锁 " + Math.round(wait / 1000) + "s）");
  var tries = 0;
  var pinTries = 0;
  var end = Date.now() + wait;
  while (Date.now() < end) {
    if (!isKeyguardLocked()) { log("屏幕已解锁"); return true; }
    try { device.wakeUpIfNeeded(); } catch (e2) {}   // 等待期间防止再次熄屏

    // 1) 已在密码键盘界面：自动输入 PIN
    if (isPinKeypadVisible()) {
      if (!pin) {
        log("检测到锁屏密码键盘，但未配置 UNLOCK.PIN，等待手动解锁");
      } else if (pinTries < pinMax) {
        pinTries++;
        log("检测到锁屏密码键盘，尝试自动输入 PIN（第 " + pinTries + "/" + pinMax + " 次）");
        if (inputPin(pin)) { log("PIN 自动解锁成功（第 " + pinTries + " 次）"); return true; }
        log("PIN 自动解锁未成功（第 " + pinTries + " 次）");
        if (pinTries >= pinMax) {
          log("PIN 已尝试 " + pinMax + " 次仍未解锁，停止重试避免系统锁死，本轮放弃");
          return false;
        }
        clearPinInput();
        if (!nap(1500)) return false;
        continue;
      }
    }

    // 2) 非键盘界面：上滑，滑出密码界面或直接解锁
    if (swipeOn && tries < maxTries) {
      tries++;
      var r = swipeUnlockOnce(tries);
      if (r) log("已执行上滑解锁 #" + tries + ": " + r.used + "(" + r.x + "," + r.y1 + "->" + r.x + "," + r.y2 + ", " + r.dur + "ms)");
      if (!nap(900)) return false;
      if (!isKeyguardLocked()) { log("上滑解锁成功（第 " + tries + " 次）"); return true; }
      continue;   // 回到循环顶部，若已滑出密码键盘则立即输 PIN
    }
    if (!nap(1200)) return false;
  }
  log("等待解锁超时（" + Math.round(wait / 1000) + "s，已尝试上滑 " + tries + " 次），本轮放弃（不盲目点击）");
  return false;
}

function wake() {
  if (!CFG.LOOP.WAKE_DEVICE) return true;
  return ensureUnlocked();
}

function goDesktop() {
  try { home(); return true; } catch (e) {}
  try { device.pressHome(); return true; } catch (e2) {}
  return false;
}

function doClick(widget) {
  if (!widget) return false;
  // click() 可能返回 false（控件不可点/点击被拦），此时不能当成功，要落到坐标点击兜底
  if (safe(function () { return widget.clickable(); }, false)) {
    var r = null;
    try { r = widget.click(); } catch (e) {}
    if (r !== false) return true;
  }
  var p = safe(function () { return widget.parent(); }, null);
  if (p && safe(function () { return p.clickable(); }, false)) {
    var r2 = null;
    try { r2 = p.click(); } catch (e2) {}
    if (r2 !== false) return true;
  }
  var b = safe(function () { return widget.bounds(); }, null);
  if (b) { click(Math.floor((b.left + b.right) / 2), Math.floor((b.top + b.bottom) / 2)); return true; }
  return false;
}

function findByLabels(labels, timeout) {
  var end = Date.now() + (timeout || 8000);
  while (Date.now() < end) {
    for (var i = 0; i < labels.length; i++) {
      var w = null;
      w = safe(function () { return text(labels[i]).findOnce(); }, null) ||
          safe(function () { return textContains(labels[i]).findOnce(); }, null) ||
          safe(function () { return desc(labels[i]).findOnce(); }, null) ||
          safe(function () { return descContains(labels[i]).findOnce(); }, null);
      if (w) return w;
    }
    nap(300);
  }
  return null;
}

function clickLabels(labels, timeout) {
  var w = findByLabels(labels, timeout);
  if (!w) {
    if (CFG.DEBUG) log("未找到文本控件: " + labels.join("/"));
    return false;
  }
  var t = safe(function () { return w.text(); }, "") || "";
  var d = safe(function () { return w.contentDescription(); }, "") || "";
  var b = safe(function () { return w.bounds(); }, null);
  if (CFG.DEBUG) {
    log("命中文本控件: text=[" + t + "] desc=[" + d + "] bounds=" +
        (b ? (b.left + "," + b.top + "," + b.right + "," + b.bottom) : "-") +
        " 候选=" + labels.join("/"));
  }
  sleepRandom();
  return doClick(w);
}

function waitAnyText(labels, timeout) {
  var end = Date.now() + (timeout || 6000);
  while (Date.now() < end) {
    if (findByLabels(labels, 200)) return true;
    nap(300);
  }
  return false;
}

function findByDescExact(str, timeout) {
  var end = Date.now() + (timeout || 8000);
  while (Date.now() < end) {
    var w = safe(function () { return desc(str).findOnce(); }, null);
    if (w) return w;
    nap(300);
  }
  return null;
}

function waitDescExact(str, timeout) {
  var end = Date.now() + (timeout || 6000);
  while (Date.now() < end) {
    if (findByDescExact(str, 200)) return true;
    nap(300);
  }
  return false;
}

function clickCoord(coord) {
  if (!coord || typeof coord.x !== "number") return false;
  sleepRandom();
  click(coord.x, coord.y);
  return true;
}

module.exports = {
  log: log, ensureDirs: ensureDirs, sleepRandom: sleepRandom, safe: safe,
  wake: wake, doClick: doClick, findByLabels: findByLabels,
  clickLabels: clickLabels, waitAnyText: waitAnyText, clickCoord: clickCoord,
  resolvePaths: resolvePaths, scriptDir: scriptDir, nap: nap, ensureDir: ensureDir,
  isStopped: isStopped, ensureUnlocked: ensureUnlocked, isKeyguardLocked: isKeyguardLocked,
  isPinKeypadVisible: isPinKeypadVisible, inputPin: inputPin, goDesktop: goDesktop
};
