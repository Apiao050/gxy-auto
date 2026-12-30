// 输入长度探测：验证周报「新增页」内容框对长文本的 setText 行为
// 用法：先解锁并手动进入 工学云 → 周报 → 右上角「+」→（草稿提示点取消）停在空白新增周报页，
//       然后在 AutoX 里运行本脚本，切回工学云页面等待它自动探测；
//       结果写入 /sdcard/Download/gxy-auto/probe-input.txt 和 run.log

var CFG = require("../config.js");
var util = require("../util.js");

var OUT = "/sdcard/Download/gxy-auto/probe-input.txt";
var lines = [];

function say(s) {
  lines.push(String(s));
  util.log(String(s));
}

function makeText(n, ch) {
  var s = "";
  for (var i = 0; i < n; i++) s += ch;
  return s;
}

function edSize() {
  try { return className("android.widget.EditText").find().size(); } catch (e) { return 0; }
}

function bigEditText() {
  var ws = null;
  try { ws = className("android.widget.EditText").find(); } catch (e) { return null; }
  var n = 0;
  try { n = ws.size(); } catch (e) {}
  var best = null, bestA = -1;
  for (var i = 0; i < n; i++) {
    var w = null;
    try { w = ws.get(i); } catch (e) { continue; }
    if (!w) continue;
    var b = util.safe(function () { return w.bounds(); }, null);
    if (!b || b.right <= b.left || b.bottom <= b.top) continue;
    var a = (b.right - b.left) * (b.bottom - b.top);
    if (a > bestA) { bestA = a; best = w; }
  }
  return best;
}

function dumpEditTexts(tag) {
  var ws = null;
  try { ws = className("android.widget.EditText").find(); } catch (e) {}
  var n = 0;
  try { n = ws.size(); } catch (e) {}
  say("---- EditText 列表 [" + tag + "] 总数=" + n + " ----");
  for (var i = 0; i < n; i++) {
    var w = null;
    try { w = ws.get(i); } catch (e) {}
    if (!w) continue;
    var txt = util.safe(function () { return w.text(); }, "") || "";
    var b = util.safe(function () { return w.bounds(); }, null);
    var bs = b ? (b.left + "," + b.top + "," + b.right + "," + b.bottom) : "-";
    var id = util.safe(function () { return w.id(); }, "") || "";
    var ed = util.safe(function () { return w.editable(); }, "?");
    say("  [" + i + "] id=" + id + " editable=" + ed + " textLen=" + txt.length + " bounds=" + bs);
  }
}

function readBack() {
  var w = bigEditText();
  if (!w) return -1;
  var t = util.safe(function () { return w.text(); }, "") || "";
  return t.length;
}

var toasts = "";
try {
  events.observeToast();
  events.on("toast", function (ev) {
    try {
      var t = "";
      if (ev) {
        if (typeof ev.text === "string") t = ev.text;
        else if (typeof ev.str === "string") t = ev.str;
        else if (typeof ev.getMessage === "function") t = String(ev.getMessage());
        else t = String(ev);
      }
      toasts += t + "; ";
    } catch (e) {}
  });
} catch (e) { say("toast 监听注册失败: " + e); }

function writeOut() {
  try {
    var dir = OUT.substring(0, OUT.lastIndexOf("/"));
    if (!files.exists(dir)) files.createDirs(dir);
    files.write(OUT, lines.join("\n"));
  } catch (e) { say("写文件失败: " + e); }
}

function main() {
  util.ensureDirs();
  say("=== 输入长度探测开始 ===");
  say("包名要求: " + CFG.APP.PKG);
  try { toast("请切到工学云「新增周报」空白页，最多等 25 秒"); } catch (e) {}

  // 等待切到工学云并且新增页出现（>=2 个 EditText）
  var end = Date.now() + 25000;
  var ready = false;
  while (Date.now() < end) {
    var pkg = "";
    try { pkg = currentPackage(); } catch (e) {}
    if (pkg === CFG.APP.PKG && edSize() >= 2) { ready = true; break; }
    util.nap(500);
  }
  say("页面就绪: " + ready + " | 当前包=" + (function () { try { return currentPackage(); } catch (e) { return ""; } })() +
      " | EditText=" + edSize());
  if (!ready) {
    say("未进入预期页面，退出");
    writeOut();
    try { toast("未进入工学云新增周报页"); } catch (e) {}
    return;
  }

  dumpEditTexts("探测前");

  var lengths = [80, 200, 300, 400, 450, 480, 500, 520, 560, 600];
  for (var k = 0; k < lengths.length; k++) {
    var L = lengths[k];
    // 清空
    var w0 = bigEditText();
    if (!w0) { say("长度 " + L + "：找不到大输入框，终止"); break; }
    try { w0.setText(""); } catch (e) {}
    util.nap(300);

    // 模拟真实流程：点一下框中心获得焦点
    var w1 = bigEditText();
    var b1 = util.safe(function () { return w1.bounds(); }, null);
    if (b1) click(Math.floor((b1.left + b1.right) / 2), Math.floor((b1.top + b1.bottom) / 2));
    util.nap(250);

    var w2 = bigEditText();
    var txt = makeText(L, "测");
    var err = "";
    toasts = "";
    try { w2.setText(txt); } catch (e) { err = String(e); }
    util.nap(900);

    var back1 = readBack();
    util.nap(600);
    var back2 = readBack();
    say("长度 " + L + " -> " + (err ? ("抛异常: " + err) : "setText ok") +
        " | 读回len(0.9s)=" + back1 + " | 读回len(1.5s)=" + back2 + " | toast=[" + toasts + "]");
    try { var wc = bigEditText(); if (wc) wc.setText(""); } catch (e) {}
    util.nap(300);
  }

  dumpEditTexts("探测后");
  writeOut();
  say("=== 探测结束 ===");
  try { toast("输入长度探测完成，看 probe-input.txt"); } catch (e) {}
}

try { main(); } catch (e) {
  say("致命错误: " + e);
  try { writeOut(); } catch (x) {}
  try { toast("探测异常: " + e); } catch (x2) {}
}
