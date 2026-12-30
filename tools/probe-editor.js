// 编辑页 UI 采集：点击内容框后若进入全屏编辑页（仅 1 个 EditText），采集其按钮与节点
// 用法：解锁并手动进入 工学云 → 周报 → 右上角 + → 草稿提示点取消 → 点一下内容输入框（进入编辑态）→
//       切到 AutoX 运行本脚本 → 立刻切回工学云，等脚本自动采集
// 输出：/sdcard/Download/gxy-auto/editor-dump.txt

var CFG = require("../config.js");
var util = require("../util.js");

var OUT = "/sdcard/Download/gxy-auto/editor-dump.txt";

function main() {
  util.ensureDirs();
  var lines = [];
  function say(s) { lines.push(String(s)); util.log(String(s)); }

  say("=== 编辑页节点采集 开始 ===");
  try { toast("10 秒内切到工学云内容编辑页"); } catch (e) {}

  var pkg = "", end = Date.now() + 25000;
  while (Date.now() < end) {
    try { pkg = currentPackage(); } catch (e) {}
    if (pkg === CFG.APP.PKG) break;
    util.nap(500);
  }
  util.nap(1200);

  try { say("窗口: pkg=" + currentPackage() + " activity=" + currentActivity()); } catch (e) {}

  var eds = null;
  try { eds = className("android.widget.EditText").find(); } catch (e) {}
  var en = util.safe(function () { return eds.size(); }, 0);
  say("EditText 数=" + en);
  for (var i = 0; i < en; i++) {
    var w = null;
    try { w = eds[i]; } catch (e1) { try { w = eds.get(i); } catch (e2) {} }
    if (!w) continue;
    var b = util.safe(function () { return w.bounds(); }, null);
    var t = util.safe(function () { return w.text(); }, "") || "";
    say("  ET[" + i + "] len=" + t.length + " bounds=" +
        (b ? (b.left + "," + b.top + "," + b.right + "," + b.bottom) : "-"));
  }

  say("==== 全部节点 ====");
  try {
    var all = classNameMatches(".*").find();
    var n = util.safe(function () { return all.size(); }, 0);
    say("总节点=" + n);
    var lim = n < 300 ? n : 300;
    for (var j = 0; j < lim; j++) {
      var o = null;
      try { o = all[j]; } catch (e3) { try { o = all.get(j); } catch (e4) {} }
      if (!o) continue;
      var cls = util.safe(function () { return o.className(); }, "") || "";
      var txt = util.safe(function () { return o.text(); }, "") || "";
      var dsc = util.safe(function () { return o.contentDescription(); }, "") || "";
      var id = util.safe(function () { return o.id(); }, "") || "";
      var clk = util.safe(function () { return o.clickable(); }, false);
      var bb = util.safe(function () { return o.bounds(); }, null);
      say("[" + j + "] " + cls + " | text=" + txt + " | desc=" + dsc + " | id=" + id +
          " | click=" + clk + " | bounds=" +
          (bb ? (bb.left + "," + bb.top + "," + bb.right + "," + bb.bottom) : "-"));
    }
  } catch (e5) {
    say("全量采集失败: " + e5);
  }

  try {
    files.write(OUT, lines.join("\n"));
    say("已写入 " + OUT);
  } catch (e6) {
    say("写入失败: " + e6);
  }
  try { toast("编辑页采集完成，看 editor-dump.txt"); } catch (e7) {}
}

try { main(); } catch (e) {
  try { toast("采集异常: " + e); } catch (x) {}
}
