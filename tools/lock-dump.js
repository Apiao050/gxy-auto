// 锁屏界面控件采集（锁屏禁止截图，改用无障碍节点树）
// 用法：解锁状态下运行本脚本 → 按提示按电源键锁屏 → 脚本自动点亮 + 上滑到密码界面 → dump 节点树
// 输出：/sdcard/Download/gxy-auto/lock-dump.txt（失败时退到 /sdcard/Download/lock-dump.txt）

var OUT = "/sdcard/Download/gxy-auto/lock-dump.txt";
var buf = [];

function say(s) {
  buf.push(String(s));
  try { console.log(String(s)); } catch (e) {}
}
function toastSafe(s) { try { toast(s); } catch (e) {} }
function nap(ms) { try { sleep(ms); return true; } catch (e) { return false; } }

function isKeyguardLocked() {
  try {
    var km = context.getSystemService(java.lang.String("keyguard"));
    return !!km.isKeyguardLocked();
  } catch (e) { return false; }
}

function boundsStr(o) {
  try {
    var b = o.bounds();
    return b.left + "," + b.top + "," + b.right + "," + b.bottom;
  } catch (e) { return "-"; }
}

function swipeUpOnce() {
  var wd = 1260, ht = 2800;
  try { wd = device.width; ht = device.height; } catch (e) {}
  var x = Math.floor(wd / 2);
  var y1 = Math.floor(ht * 0.90);
  var y2 = Math.floor(ht * 0.12);
  try { swipe(x, y1, x, y2, 700); return true; } catch (e) {
    try { gesture(700, [x, y1], [x, y2]); return true; } catch (e2) { return false; }
  }
}

function writeOut() {
  var text = buf.join("\n");
  try {
    var dir = OUT.substring(0, OUT.lastIndexOf("/"));
    try { if (!files.exists(dir)) files.createDirs(dir); } catch (e) {}
    var f = open(OUT, "w");
    f.write(text);
    f.flush();
    f.close();
    return true;
  } catch (e) {
    try {
      OUT = "/sdcard/Download/lock-dump.txt";
      var f2 = open(OUT, "w");
      f2.write(text);
      f2.flush();
      f2.close();
      return true;
    } catch (e2) { return false; }
  }
}

function probe(label, fn) {
  try {
    var v = fn();
    var extra = "";
    if (v) extra = " bounds=" + boundsStr(v);
    say(label + " => " + (v ? "有" + extra : "null"));
  } catch (e2) {
    say(label + " => 异常: " + e2);
  }
}

function main() {
  var d = new Date();
  say("=== 锁屏节点采集 " + d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate() +
      " " + d.getHours() + ":" + d.getMinutes() + ":" + d.getSeconds() + " ===");
  try { say("屏幕: " + device.width + "x" + device.height); } catch (e) {}
  try { auto.waitFor(); } catch (e) {}

  toastSafe("请立即按电源键锁屏，6 秒后自动采集");
  say("等待 6 秒，请此时按电源键锁屏");
  if (!nap(6000)) return;
  say("亮屏前 keyguard=" + isKeyguardLocked());

  try { device.wakeUpIfNeeded(); } catch (e) {}
  nap(1500);
  say("点亮后 keyguard=" + isKeyguardLocked());

  if (!isKeyguardLocked()) {
    say("当前未处于锁屏状态（未锁屏或未设密码），后面的节点是普通界面，仅供参考");
  }

  say("执行上滑一次，尝试进入密码输入界面");
  say("上滑结果=" + swipeUpOnce());
  nap(1800);
  say("上滑后 keyguard=" + isKeyguardLocked());

  var pkg = "", act = "";
  try { pkg = currentPackage(); } catch (e) {}
  try { act = currentActivity(); } catch (e) {}
  say("当前窗口 pkg=" + pkg + " activity=" + act);

  say("");
  say("==== 数字键探测 ====");
  probe("text('1').findOnce()", function () { return text("1").findOnce(); });
  probe("desc('1').findOnce()", function () { return desc("1").findOnce(); });
  probe("text('5').findOnce()", function () { return text("5").findOnce(); });
  probe("text('9').findOnce()", function () { return text("9").findOnce(); });
  probe("text('0').findOnce()", function () { return text("0").findOnce(); });
  probe("text('确定').findOnce()", function () { return text("确定").findOnce(); });
  probe("text('OK').findOnce()", function () { return text("OK").findOnce(); });

  say("");
  say("==== 全量节点（classNameMatches .*）====");
  try {
    var all = classNameMatches(".*").find();
    var n = 0;
    try { n = all.size(); } catch (e) {}
    say("总数: " + n);
    var lim = n < 250 ? n : 250;
    for (var i = 0; i < lim; i++) {
      var o = null;
      try { o = all[i]; } catch (e1) { try { o = all.get(i); } catch (e2) {} }
      if (!o) continue;
      var cls = "", txt = "", dsc = "", id = "", clk = false, en = false, vis = false;
      try { cls = o.className(); } catch (e) {}
      try { txt = o.text(); } catch (e) {}
      try { dsc = o.contentDescription(); } catch (e) {}
      try { id = o.id(); } catch (e) {}
      try { clk = o.clickable(); } catch (e) {}
      try { en = o.enabled(); } catch (e) {}
      try { vis = o.visibleToUser(); } catch (e) {}
      say("[" + i + "] " + cls + " | text=" + txt + " | desc=" + dsc + " | id=" + id +
          " | click=" + clk + " | en=" + en + " | vis=" + vis + " | bounds=" + boundsStr(o));
    }
  } catch (e) {
    say("全量采集失败: " + e);
  }

  say("");
  var ok = writeOut();
  say("写入结果: " + (ok ? "成功 -> " + OUT : "失败"));
  toastSafe(ok ? ("已写入 " + OUT) : "写入失败");
}

try { main(); } catch (e) {
  say("致命错误: " + e);
  try { writeOut(); } catch (x) {}
  toastSafe("采集异常: " + e);
}
