// 控件采集 - 全防护诊断版（零依赖，AutoX.js v7 / Android 16）
// 特性：全局函数存在性自检、所有调用带兜底、完整错误写入文件

var buf = [];
var KEY = [];
var writeReport = [];
var finalPath = "";

function L(s) { buf.push(String(s)); }
function say(s) { L(s); try { console.log(String(s)); } catch (e) {} }
function toastSafe(s) { try { toast(s); } catch (e) {} }

function nap(ms) {
  try { sleep(ms); return true; }
  catch (e) { return false; }
}

function scriptDir() {
  var p = "";
  try { p = engines.myEngine().getSource(); } catch (e) { return ""; }
  if (!p) return "";
  var i = p.lastIndexOf("/");
  return i > 0 ? p.substring(0, i) : "";
}

function candidatePaths() {
  // 仅写实测可写目录：Android 16 下 /sdcard 根目录与脚本目录均不可写
  return [
    "/sdcard/Download/gxy-auto/ui-dump.txt",
    "/sdcard/Download/ui-dump.txt"
  ];
}

function errStr(e) {
  try { return String(e); } catch (x) { return "(异常对象)" + ""; }
}

function ensureDirOf(p) {
  var slash = p.lastIndexOf("/");
  var dir = p.substring(0, slash);
  if (!dir) return;
  try {
    if (!files.exists(dir)) {
      try { files.createDirs(dir); } catch (e) { try { files.createDir(dir); } catch (e2) {} }
    }
  } catch (e) {}
}

function writeAll() {
  var paths = candidatePaths();
  var ok = false;
  var text = buf.join("\n");
  for (var i = 0; i < paths.length; i++) {
    var p = paths[i];
    say("  写入尝试[" + i + "]: " + p);
    try {
      ensureDirOf(p);
      say("  目录已就绪，准备打开文件");
      var f = open(p, "w");
      say("  文件已打开，开始写入 " + text.length + " 字符");
      f.write(text);
      f.flush();
      f.close();
      say("  写入并关闭完成");
      writeReport.push("成功: " + p);
      if (!ok) { finalPath = p; ok = true; }
    } catch (e) {
      say("  写入异常: " + errStr(e));
      writeReport.push("失败: " + p + " -> " + errStr(e));
    }
  }
  if (ok) {
    try {
      var dd = new Date();
      var hh = dd.getHours() < 10 ? "0" + dd.getHours() : "" + dd.getHours();
      var mm = dd.getMinutes() < 10 ? "0" + dd.getMinutes() : "" + dd.getMinutes();
      var ss = dd.getSeconds() < 10 ? "0" + dd.getSeconds() : "" + dd.getSeconds();
      var extra = "/sdcard/Download/gxy-auto/ui-dump-" + hh + mm + ss + ".txt";
      var f2 = open(extra, "w");
      f2.write(text);
      f2.flush();
      f2.close();
      say("  时间戳副本: " + extra);
    } catch (e) {}
  }
  return ok;
}

var KEYWORDS = ["签到", "打卡", "日报", "周报", "月报", "提交", "保存", "发布", "填写", "新增", "实习", "报告"];

function hitKeyword(t) {
  if (!t) return false;
  for (var i = 0; i < KEYWORDS.length; i++) {
    if (t.indexOf(KEYWORDS[i]) >= 0) return true;
  }
  return false;
}

function selfCheck() {
  say("=== 全局函数自检（typeof 不抛错）===");
  var names = ["sleep", "toast", "click", "currentPackage", "currentActivity",
               "className", "open", "files", "engines", "auto", "app", "console"];
  var missing = [];
  for (var i = 0; i < names.length; i++) {
    var n = names[i];
    var t = "unknown";
    try { t = typeof eval(n); } catch (e) { t = "ERR:" + e; }
    say("  typeof " + n + " = " + t);
    if (t === "undefined") missing.push(n);
  }
  if (missing.length > 0) say("缺失函数: " + missing.join(", "));
  else say("所有必需全局函数均存在");
}

function main() {
  say("=== AutoX 控件采集 v7-全节点版 ===");
  var d0 = new Date();
  say("时间: " + d0.getFullYear() + "-" + (d0.getMonth() + 1) + "-" + d0.getDate() +
      " " + d0.getHours() + ":" + d0.getMinutes());
  try { say("引擎版本: " + app.autojs.versionName); } catch (e) {}
  try { say("脚本目录: " + scriptDir()); } catch (e) {}

  say("");
  selfCheck();

  say("");
  say("[1/5] 等待无障碍服务");
  try { auto.waitFor(); say("无障碍: 已就绪"); }
  catch (e) { say("无障碍等待失败: " + e); }

  say("");
  say("[2/5] 等待切换到工学云页面");
  var target = "com.smilingmobile.practice";
  var cur = "";
  var switched = false;
  for (var w = 0; w < 16; w++) {
    try { cur = currentPackage(); } catch (e) { cur = ""; }
    if (cur === target) { switched = true; break; }
    toastSafe("请切到工学云签到页 " + (16 - w) + "s");
    nap(1000);
  }
  if (switched) {
    // 包名匹配后窗口树可能还没刷完，多等一会并二次确认，避免采到上一个界面
    for (var st = 0; st < 6; st++) {
      nap(500);
      try { cur = currentPackage(); } catch (e) {}
      if (cur === target) break;
      switched = (cur === target);
    }
  }
  say("切换结果: " + (switched ? "已检测到工学云在前台" : "超时，当前包名: " + cur));
  if (!switched) say("提示: 重新运行脚本，启动后立刻切到工学云签到页");

  say("");
  say("当前应用信息");
  var pkg = "";
  try {
    pkg = currentPackage();
    say("当前包名: " + pkg);
    KEY.push("包名: " + pkg);
  } catch (e) { say("包名读取失败: " + e); }
  try { say("当前活动: " + currentActivity()); } catch (e) {}

  say("");
  say("[3/5] 采集控件树");
  var classes = [
    "android.widget.TextView",
    "android.widget.Button",
    "android.widget.EditText",
    "android.widget.ImageView",
    "android.widget.CheckBox",
    "android.widget.RadioButton",
    "android.webkit.WebView",
    "android.widget.ImageButton",
    "android.view.View",
    "android.widget.FrameLayout",
    "android.widget.LinearLayout"
  ];
  for (var c = 0; c < classes.length; c++) {
    var cname = classes[c];
    try {
      var uc = className(cname).find();
      var n = 0;
      try { n = uc.size(); } catch (e) { n = 0; }
      say("");
      say("==== " + cname + " 共 " + n + " 个 ====");
      var limit = n < 50 ? n : 50;
      for (var i = 0; i < limit; i++) {
        try {
          var o = null;
          try { o = uc[i]; } catch (e1) { try { o = uc.get(i); } catch (e2) {} }
          if (!o) { say("  [" + i + "] 控件取出失败"); continue; }

          var txt = "";
          try { txt = o.text(); } catch (e) {}
          var dsc = "";
          try { dsc = o.contentDescription(); }
          catch (e) { try { dsc = o.desc(); } catch (e2) {} }
          var id = "";
          try { id = o.id(); } catch (e) {}
          var clk = false;
          try { clk = o.clickable(); } catch (e) {}
          var bstr = "-";
          try { var b = o.bounds(); bstr = b.left + "," + b.top + "," + b.right + "," + b.bottom; }
          catch (e) {}

          say("  [" + i + "] text=" + txt + " | desc=" + dsc + " | id=" + id +
              " | clickable=" + clk + " | bounds=" + bstr);

          var label = txt || dsc;
          if (label && hitKeyword(label)) {
            KEY.push(cname.replace("android.widget.", "") + " [" + label + "] clickable=" + clk +
                     " bounds=" + bstr);
          }
        } catch (e) {
          say("  [" + i + "] 读取异常: " + e);
        }
      }
      if (n > limit) say("  ... 其余 " + (n - limit) + " 个已省略");
    } catch (e) {
      say("");
      say("==== " + cname + " 采集失败: " + e + " ====");
    }
  }

  say("");
  say("==== 全量节点兜底（classNameMatches 匹配任意类，找自定义控件）====");
  try {
    var all = classNameMatches(".*").find();
    var an = 0;
    try { an = all.size(); } catch (e) { an = 0; }
    say("全部节点数: " + an);
    var al = an < 150 ? an : 150;
    for (var ai = 0; ai < al; ai++) {
      try {
        var aw = null;
        try { aw = all[ai]; } catch (e1) { try { aw = all.get(ai); } catch (e2) {} }
        if (!aw) continue;
        var acls = ""; try { acls = aw.className(); } catch (e) {}
        var atxt = ""; try { atxt = aw.text(); } catch (e) {}
        var adsc = ""; try { adsc = aw.contentDescription(); } catch (e) {}
        var aid = ""; try { aid = aw.id(); } catch (e) {}
        var aclk = false; try { aclk = aw.clickable(); } catch (e) {}
        var ab = "-";
        try { var abb = aw.bounds(); ab = abb.left + "," + abb.top + "," + abb.right + "," + abb.bottom; } catch (e) {}
        say("  [" + ai + "] class=" + acls + " text=" + atxt + " | desc=" + adsc +
            " | id=" + aid + " | clickable=" + aclk + " | bounds=" + ab);
      } catch (e) {}
    }
    if (an > al) say("  ... 其余 " + (an - al) + " 个已省略");
  } catch (e) {
    say("全量匹配失败: " + e);
  }

  say("");
  say("[4/5] 写入文件");
  var wrote = writeAll();
  for (var r = 0; r < writeReport.length; r++) say(writeReport[r]);
  say("写入结果: " + (wrote ? "成功 -> " + finalPath : "全部失败"));

  say("");
  say("[5/5] 结果提示");
  say("========== 关键发现 ==========");
  for (var k = 0; k < KEY.length; k++) say(KEY[k]);
  if (KEY.length <= 1) say("(未发现含关键词按钮，请确认停留在签到/报告页面)");

  if (pkg) { toastSafe("包名: " + pkg); nap(1200); }
  var shown = 0;
  for (var m = 1; m < KEY.length && shown < 8; m++) {
    toastSafe(KEY[m]);
    nap(1300);
    shown++;
  }
  nap(600);
  toastSafe(wrote ? ("已保存: " + finalPath) : "文件写入全部失败");
}

try {
  main();
} catch (e) {
  L("");
  L("=== 致命错误（脚本级）===");
  L("错误: " + String(e));
  try { L("堆栈: " + e.stack); } catch (x) {}
  try { writeAll(); } catch (x2) {}
  toastSafe("采集失败: " + String(e));
}
