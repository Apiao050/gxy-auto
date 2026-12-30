var CFG = require("./config.js");
var util = require("./util.js");

function ensureApp() {
  // 任务中途可能被系统重新锁屏，每次启动 App 前再确认一次解锁
  if (!util.ensureUnlocked()) throw new Error("屏幕未解锁，无法启动应用");
  // 已在工学云前台就不再重启，避免每次重试把页面拉回首页来回跳
  var inApp = false;
  try { inApp = (currentPackage() === CFG.APP.PKG); } catch (e) {}
  if (inApp) { util.log("已在工学云前台，不重复启动"); return; }
  var ok = false;
  try { ok = app.launchPackage(CFG.APP.PKG); } catch (e) {}
  if (!ok) {
    try { ok = app.launchApp(CFG.APP.NAME); } catch (e) {}
  }
  if (!ok) throw new Error("无法启动应用: " + CFG.APP.NAME + " / " + CFG.APP.PKG);
  util.nap(CFG.APP.LAUNCH_WAIT);
}

function pickEditText() {
  var widgets = [];
  try { widgets = className("android.widget.EditText").find(); } catch (e) { return null; }
  var count = widgets.size();
  var best = null, bestArea = 0;
  for (var i = 0; i < count; i++) {
    var w = widgets.get(i);
    if (!w) continue;
    var b = util.safe(function () { return w.bounds(); }, null);
    if (!b || b.right <= b.left || b.bottom <= b.top) continue;
    var area = (b.right - b.left) * (b.bottom - b.top);
    if (area > bestArea) { bestArea = area; best = w; }
  }
  return best;
}

function fillInput(content) {
  var input = pickEditText();
  if (!input) return false;
  var b = util.safe(function () { return input.bounds(); }, null);
  if (b) click(Math.floor((b.left + b.right) / 2), Math.floor((b.top + b.bottom) / 2));
  util.nap(300);
  var done = false;
  try { input.setText(content); done = true; } catch (e) {}
  if (!done) {
    try { input.setText(""); input.setText(content); done = true; } catch (e) {}
  }
  if (!done) {
    try { input.focus(); input.setText(content); done = true; } catch (e) {}
  }
  if (!done) {
    try { setText(content); done = true; } catch (e) {}
  }
  util.nap(400);
  return done;
}

// 轻量查找：只做 text/desc 精确 findOnce（开销小，用于高频轮询）
function findDialogButtonLight(labels) {
  for (var i = 0; i < labels.length; i++) {
    var w = util.safe(function () { return text(labels[i]).findOnce(); }, null) ||
            util.safe(function () { return desc(labels[i]).findOnce(); }, null);
    if (w) return { w: w, label: labels[i] };
  }
  return null;
}

function findDialogButton(labels) {
  var hit = findDialogButtonLight(labels);
  if (hit) return hit;
  // 兜底：弹窗按钮也可能是自定义 View（desc 带多余字符），全量扫描找可点控件
  var names = ["android.widget.Button", "android.view.View"];
  for (var k = 0; k < names.length; k++) {
    var uc = util.safe(function () { return className(names[k]).find(); }, null);
    if (!uc) continue;
    var n = util.safe(function () { return uc.size(); }, 0);
    for (var j = 0; j < n; j++) {
      var c = util.safe(function () { return uc.get(j); }, null);
      if (!c) continue;
      if (!util.safe(function () { return c.clickable(); }, false)) continue;
      var t = util.safe(function () { return c.text(); }, "") || "";
      var d = util.safe(function () { return c.contentDescription(); }, "") || "";
      var s = t + "|" + d;
      for (var m = 0; m < labels.length; m++) {
        if (s.indexOf(labels[m]) >= 0) return { w: c, label: labels[m] };
      }
    }
  }
  return null;
}

function clickDialogHit(hit) {
  util.log("关闭成功弹窗，点击「" + hit.label + "」");
  var p = util.safe(function () { return hit.w.parent(); }, null);
  var target = (p && util.safe(function () { return p.clickable(); }, false)) ? p : hit.w;
  util.nap(250);
  util.doClick(target);
  util.nap(500);
  return true;
}

function dismissSuccessDialog() {
  // 日报提交成功后弹「日报提交成功」确认框，必须点确定关闭，否则下次任务会卡在弹窗上
  var hit = findDialogButton(["确定", "知道了", "完成"]);
  if (!hit) return false;
  return clickDialogHit(hit);
}

// 提交后轮询等待成功回执；命中返回 true（内部负责关闭成功弹窗），超时返回 false
function waitSubmitReceipt(ms, labels, dlgLabels, toastBox) {
  var end = Date.now() + ms;
  var round = 0;
  while (Date.now() < end) {
    round++;
    // 1) toast 命中（最轻）
    var t = toastBox.text;
    for (var i = 0; i < labels.length; i++) {
      if (t.indexOf(labels[i]) >= 0) {
        util.log("提交回执(toast): " + t.replace(/\n/g, " ").replace(/\s+$/, ""));
        dismissSuccessDialog();
        return true;
      }
    }
    // 2) 轻量精确查找：成功弹窗的「确定」按钮一旦出现立刻点掉并返回（不空等）
    var lite = findDialogButtonLight(dlgLabels);
    if (lite) {
      util.log("提交回执: 检测到成功弹窗，立刻关闭");
      clickDialogHit(lite);
      return true;
    }
    // 3) 轻量页面文本
    if (util.findByLabels(labels, 120)) {
      util.log("提交回执(页面文本)");
      dismissSuccessDialog();
      return true;
    }
    // 4) 每 3 轮才做重量查询（全量扫描弹窗 + 检查是否已离开编辑页），避免轮询本身拖慢返回
    if (round % 3 === 0) {
      if (dismissSuccessDialog()) {
        util.log("提交回执: 全量扫描检测到成功弹窗并关闭");
        return true;
      }
      if (freshEditTexts().length === 0) {
        util.log("提交后已离开编辑页（输入框消失），判定提交成功");
        return true;
      }
    }
    util.nap(400);
  }
  return false;
}

// 新增周报/月报页右上角按钮（提交/保存）没有 text/desc/id，无障碍只能按位置找：
// 实测 Button bounds=986,160,1210,254（屏 1260x2800）；按「顶部区域 + 靠右 + 可点击」匹配
function findTopRightSubmitButton() {
  var wd = 1260, ht = 2800;
  try { wd = device.width; ht = device.height; } catch (e) {}
  var names = ["android.widget.Button", "android.view.View", "android.widget.ImageView"];
  for (var k = 0; k < names.length; k++) {
    var uc = util.safe(function () { return className(names[k]).find(); }, null);
    if (!uc) continue;
    var n = util.safe(function () { return uc.size(); }, 0);
    for (var i = 0; i < n; i++) {
      var w = util.safe(function () { return uc.get(i); }, null);
      if (!w) continue;
      if (!util.safe(function () { return w.clickable(); }, false)) continue;
      var b = util.safe(function () { return w.bounds(); }, null);
      if (!b || b.right <= b.left || b.bottom <= b.top) continue;
      if (b.top > ht * 0.15) continue;
      if (b.right < wd * 0.7) continue;
      return w;
    }
  }
  return null;
}

function submit() {
  var toastBox = { text: "" };
  try {
    events.observeToast();
    events.on("toast", function (ev) {
      try { toastBox.text += ((ev && ev.text) || "") + "\n"; } catch (e) {}
    });
  } catch (e) { util.log("observeToast 注册失败(不影响点击): " + e); }

  var labels = CFG.UI.SUBMIT_SUCCESS || [];
  var dlgLabels = ["确定", "知道了", "完成", "好的"];

  util.log("submit: 准备点击提交按钮");
  var clicked = util.clickLabels(CFG.UI.SUBMIT_LABELS, 8000);
  util.log("submit: clickLabels=" + clicked);
  if (!clicked) clicked = util.clickCoord(CFG.UI.COORDS.submit);
  if (!clicked) throw new Error("未找到提交按钮");
  util.log("已点击提交按钮，等待回执");

  // 第一段：8 秒内认出成功（弹窗 / toast / 页面文字 / 离开编辑页）就立刻返回
  if (waitSubmitReceipt(8000, labels, dlgLabels, toastBox)) return true;

  // 8 秒无回执：先看是否已离开编辑页（输入框消失 = 已提交成功）
  if (freshEditTexts().length === 0) {
    util.log("提交后已离开编辑页（输入框消失），判定提交成功");
    return true;
  }
  // 仍停留在编辑页：说明刚才按文字匹配点到的不是真正的提交按钮（该页右上角按钮无 text/desc/id）。
  // 补点右上角位置按钮再等 6 秒。
  util.log("submit: 8 秒未捕获回执，改点页面右上角按钮（文字匹配可能点到了别处）");
  var topBtn = findTopRightSubmitButton();
  if (topBtn) {
    var tb = util.safe(function () { return topBtn.bounds(); }, null);
    util.log("submit: 右上角按钮 bounds=" +
        (tb ? (tb.left + "," + tb.top + "," + tb.right + "," + tb.bottom) : "-"));
    var r = util.doClick(topBtn);
    util.log("submit: 右上角按钮 doClick=" + r);
    if (waitSubmitReceipt(6000, labels, dlgLabels, toastBox)) return true;
  } else {
    util.log("submit: 未找到右上角按钮");
  }

  if (toastBox.text) util.log("提交后 toast: " + toastBox.text.replace(/\n/g, " "));
  var leftCount = freshEditTexts().length;
  util.log("提交后停留页面 EditText=" + leftCount + "，无成功回执");
  if (leftCount > 0) {
    // 仍在编辑页 = 提交没生效。之前这里无条件返回 true，导致「没提交也记成功」的假成功，
    // 必须判失败，交给 core 重试（重试前会重新进入空白新增页）。
    util.log("submit: 仍停留在编辑页，判定本次提交失败（不记录完成标记）");
    return false;
  }
  util.log("submit: 已离开编辑页（输入框消失），判定提交成功");
  return true;
}

function isExcluded(label, excludes) {
  // 注意：自定义 View 的 text() 常为空，内容全在 contentDescription 里。
  // 空值不能当成「排除」，否则真正的签到按钮会被过滤掉。交给后续 clickable 判断。
  if (!label) return false;
  for (var i = 0; i < excludes.length; i++) {
    if (label.indexOf(excludes[i]) >= 0) return true;
  }
  return false;
}

// 找签到页底部的「签到」圆形按钮
// 实测(nano dump)：android.view.View，contentDescription="签到\n20:31"（带换行+当前时间），clickable=true
// 页面还有 desc="签到" 的标题（不可点）与 desc="签到规则"（可点但排除）
function findSignButton(timeout) {
  var end = Date.now() + (timeout || 8000);
  var excludes = CFG.UI.CHECKIN_EXCLUDE || [];
  var key = CFG.UI.CHECKIN_BUTTON || "签到";
  var wd = 1260, ht = 2800;
  try { wd = device.width; ht = device.height; } catch (e) {}
  while (Date.now() < end) {
    var parentFallback = null;
    // 不信任 descStartsWith selector（v7 实测会返回 desc 为空的控件），全量扫描自己判断
    var all = util.safe(function () { return className("android.view.View").find(); }, null);
    if (all) {
      var n = util.safe(function () { return all.size(); }, 0);
      for (var i = 0; i < n; i++) {
        var w = util.safe(function () { return all.get(i); }, null);
        if (!w) continue;
        var dsc = util.safe(function () { return w.contentDescription(); }, "") || "";
        var txt = util.safe(function () { return w.text(); }, "") || "";
        var clk = util.safe(function () { return w.clickable(); }, false);
        if (dsc.indexOf(key) < 0 && txt.indexOf(key) < 0) continue;
        if (isExcluded(dsc, excludes) || isExcluded(txt, excludes)) continue;
        var b = util.safe(function () { return w.bounds(); }, null);
        if (!b) continue;
        var bw = b.right - b.left, bh = b.bottom - b.top;
        if (bw >= wd * 0.9 && bh >= ht * 0.9) continue;  // 排除全屏遮罩
        util.log("  签到候选 text=" + txt + " desc=" + dsc + " clickable=" + clk +
                 " bounds=" + b.left + "," + b.top + "," + b.right + "," + b.bottom);
        if (clk) return w;
        if (!parentFallback) {
          var p = util.safe(function () { return w.parent(); }, null);
          if (p && util.safe(function () { return p.clickable(); }, false)) {
            var pb = util.safe(function () { return p.bounds(); }, null);
            if (!pb || (pb.right - pb.left) < wd * 0.9) parentFallback = p;
          }
        }
      }
    }
    if (parentFallback) return parentFallback;
    util.nap(300);
  }
  return null;
}

// 坐标兜底：签到按钮固定在底部中央（实测 bounds 470,2498,773,2800，屏 1260x2800）
function clickSignByCoord() {
  var wd = 1260, ht = 2800;
  try { wd = device.width; ht = device.height; } catch (e) {}
  var x = Math.floor(wd * 0.49);
  var y = Math.floor(ht * 0.946);
  util.log("签到坐标兜底点击: " + x + "," + y);
  click(x, y);
  return true;
}

function findClickableByLabels(labels, timeout) {
  var end = Date.now() + (timeout || 6000);
  while (Date.now() < end) {
    for (var i = 0; i < labels.length; i++) {
      var lb = labels[i];
      var uc = util.safe(function () { return desc(lb).find(); }, null) ||
               util.safe(function () { return text(lb).find(); }, null);
      if (uc) {
        var n = util.safe(function () { return uc.size(); }, 0);
        for (var j = 0; j < n; j++) {
          var w = util.safe(function () { return uc.get(j); }, null);
          if (!w) continue;
          if (util.safe(function () { return w.clickable(); }, false)) return w;
          var p = util.safe(function () { return w.parent(); }, null);
          if (p && util.safe(function () { return p.clickable(); }, false)) return p;
        }
      }
    }
    util.nap(300);
  }
  return null;
}

// 判定当前是否真的在签到页。
// 首页九宫格/锁屏界面既没有 desc="签到规则"，也不会有 findSignButton 能命中的
// 「desc=签到\n时间 且可点」的自定义 View，所以这两个是可靠的页面指纹。
function isSignPage() {
  var rule = util.safe(function () { return desc("签到规则").findOnce(); }, null);
  if (rule) return true;
  return !!findSignButton(300);
}

function doCheckin() {
  util.log("执行签到动作");
  ensureApp();
  util.nap(1500);

  // 1) 必须先真正确认进入签到页；确认不了就不点任何按钮
  //    （之前锁屏态下 selector 全空 → 坐标兜底乱点 → 「按钮消失」被误判成功）
  var entered = isSignPage();
  if (!entered) {
    for (var a = 0; a < 3; a++) {
      if (!goHome()) { util.nap(800); continue; }
      var entry = findClickableByLabels(CFG.UI.CHECKIN_ENTRY_LABELS || [], 4000);
      if (!entry) { util.log("首页未找到「签到」入口（第 " + (a + 1) + " 次）"); continue; }
      util.log("点击首页入口进入签到页");
      util.sleepRandom();
      util.doClick(entry);
      util.nap(1800);
      entered = isSignPage();
      if (entered) break;
    }
  }
  util.log("签到页确认: " + (entered ? "已进入" : "未进入"));
  if (!entered) throw new Error("未能确认进入签到页，本轮不执行点击（避免锁屏态假成功）");

  // 2) 已确认在签到页，控件优先、坐标兜底
  var btn = findSignButton(6000);
  if (btn) {
    util.sleepRandom();
    util.doClick(btn);
    util.log("已点击「" + CFG.UI.CHECKIN_BUTTON + "」按钮（控件定位）");
  } else {
    util.log("签到页内未匹配到按钮控件，改用坐标兜底");
    clickSignByCoord();
  }
  util.nap(1500);

  // 3) 当天重复签到时才会弹「请选择」框；首次签到不会弹。取消即可，不留弹窗
  var picker = util.safe(function () { return textContains("请选择").findOnce(); }, null) ||
               util.safe(function () { return descContains("请选择").findOnce(); }, null);
  if (picker) {
    util.log("检测到重复签到选择框，取消（今天可能已签到过）");
    if (!util.clickLabels(["取消"], 2000)) { try { back(); } catch (e) {} }
    util.nap(800);
    return true;
  }

  var ok = util.waitAnyText(CFG.UI.CHECKIN_SUCCESS, 6000);
  if (ok) { util.log("签到校验: 成功回执已出现"); return true; }

  // 4) 只有在「已确认进入签到页」的前提下，按钮状态变化/消失才能算成功
  var stillOriginal = false;
  for (var k = 0; k < 6; k++) {
    var probe = util.safe(function () { return descStartsWith("签到").findOnce(); }, null);
    if (probe) {
      var pd = util.safe(function () { return probe.contentDescription(); }, "") || "";
      util.log("签到校验: 按钮当前 desc=" + pd.replace(/\n/g, "\\n"));
      if (pd.indexOf("\n") < 0 || pd.indexOf("已") >= 0) {
        util.log("签到校验: 按钮状态已变化，判定签到成功");
        return true;
      }
      stillOriginal = true;   // desc 仍是「签到\n时间」，说明没点中
    }
    util.nap(500);
  }
  if (stillOriginal) {
    util.log("签到校验: 按钮仍是原始状态，判定签到未生效（本轮失败，将重试）");
    throw new Error("签到按钮点击后无状态变化");
  }
  util.log("签到校验: 未捕获回执但已从签到页跳走，判定完成");
  return true;
}

function editTextText(w) {
  var t = util.safe(function () { return w.text(); }, "");
  return t || "";
}

// 重新查一次 EditText 列表（UiObject 的 text() 读的是取控件那刻的快照，setText 后旧对象读不到新值）
function freshEditTexts() {
  var out = [];
  var ws = [];
  try { ws = className("android.widget.EditText").find(); } catch (e) { return out; }
  var n = util.safe(function () { return ws.size(); }, 0);
  for (var i = 0; i < n; i++) {
    var w = util.safe(function () { return ws.get(i); }, null);
    if (!w) continue;
    out.push({ w: w, idx: i, text: editTextText(w) });
  }
  return out;
}

// 每次现查可见 EditText，按面积从大到小排序：0=最大=正文，末尾=最小=标题。
// 周报长文本填入后页面会滚屏/进入全屏编辑页，EditText 数量和原始序号会变；
// 旧的「按初始 idx 读回」会读到空（误判输入失败）。这里一律按面积现选、按文本内容校验。
function freshFields() {
  var out = [];
  var ws = [];
  try { ws = className("android.widget.EditText").find(); } catch (e) { return out; }
  var n = util.safe(function () { return ws.size(); }, 0);
  for (var i = 0; i < n; i++) {
    var w = util.safe(function () { return ws.get(i); }, null);
    if (!w) continue;
    var b = util.safe(function () { return w.bounds(); }, null);
    if (!b || b.right <= b.left || b.bottom <= b.top) continue;
    out.push({ w: w, rawIdx: i, area: (b.right - b.left) * (b.bottom - b.top), b: b });
  }
  out.sort(function (x, y) { return y.area - x.area; });
  return out;
}

function fieldText(f) {
  if (!f) return "";
  return editTextText(f.w);
}

function pickField(arr, kind) {
  if (!arr || !arr.length) return null;
  if (kind === "content") return arr[0];           // 面积最大 = 正文
  if (arr.length < 2) return null;                 // 只剩 1 个框时它是正文/编辑页，不能当标题覆盖
  return arr[arr.length - 1];                      // 面积最小 = 标题
}

// 校验必须按「文本内容」匹配，而不是旧序号：全屏编辑页里正文会变成唯一的 EditText
function verifyField(kind, text) {
  var arr = freshFields();
  var best = 0;
  var head = text.substring(0, Math.min(12, text.length));
  var minLen = Math.min(5, text.length);
  for (var i = 0; i < arr.length; i++) {
    var t = fieldText(arr[i]);
    if (t === text) return { ok: true, len: t.length };
    if (kind === "content" && t.length >= minLen && t.indexOf(head) === 0) {
      return { ok: true, len: t.length };
    }
    if (kind === "title" && t.length > best && t.length <= text.length + 8) best = t.length;
    if (kind === "content" && t.length > best) best = t.length;
  }
  return { ok: false, len: best };
}

// 填写一个字段。每次都用最新查到的控件与最新 bounds，不依赖旧序号。
function fillField(kind, text) {
  var arr = freshFields();
  var target = pickField(arr, kind);
  if (!target) {
    util.log("  " + kind + " 填写失败: 当前无可选输入框（数量=" + arr.length + "）");
    return false;
  }

  // 尝试1：直接控件 setText（不先点击，避免点击引发滚动/全屏编辑页）
  try { target.w.setText(text); } catch (e1) {}
  util.nap(450);
  var v = verifyField(kind, text);
  if (v.ok) {
    util.log("  " + kind + " 填写成功 len=" + v.len);
    return true;
  }

  // 尝试2：点击最新 bounds 中心获得焦点，点击后重新按面积选字段再 setText
  arr = freshFields();
  target = pickField(arr, kind);
  if (target) {
    var b = target.b;
    try { click(Math.floor((b.left + b.right) / 2), Math.floor((b.top + b.bottom) / 2)); } catch (e2) {}
    util.nap(500);
    arr = freshFields();
    target = pickField(arr, kind);
    if (target) {
      // 若点击后页面已切换（如内容框进入全屏编辑页），新控件可能还未获焦，再点一次它的新 bounds
      var b2 = target.b;
      try { click(Math.floor((b2.left + b2.right) / 2), Math.floor((b2.top + b2.bottom) / 2)); } catch (e3b) {}
      util.nap(300);
      arr = freshFields();
      target = pickField(arr, kind);
      if (target) {
        try { target.w.setText(text); } catch (e3) {}
        util.nap(450);
        v = verifyField(kind, text);
        if (v.ok) {
          util.log("  " + kind + " 填写成功 len=" + v.len + "（点击后重新定位）");
          return true;
        }
      }
    }
  }

  // 尝试3：全局 setText(最新原始序号, text)
  arr = freshFields();
  target = pickField(arr, kind);
  if (target) {
    try { setText(target.rawIdx, text); } catch (e4) {}
    util.nap(450);
    v = verifyField(kind, text);
    if (v.ok) {
      util.log("  " + kind + " 填写成功 len=" + v.len + "（全局 setText）");
      return true;
    }
  }

  // 尝试4：清空后重设（重新取最新控件）
  arr = freshFields();
  target = pickField(arr, kind);
  if (target) {
    try { target.w.setText(""); util.nap(150); target.w.setText(text); } catch (e5) {}
    util.nap(450);
    v = verifyField(kind, text);
    if (v.ok) {
      util.log("  " + kind + " 填写成功 len=" + v.len + "（清空重设）");
      return true;
    }
  }

  util.log("  " + kind + " 填写失败: 目标len=" + text.length + " 读回len=" + v.len +
           " 当前框数=" + freshFields().length);
  return false;
}

function existsDescOrText(label) {
  var w = null;
  try { w = desc(label).findOnce(); } catch (e) {}
  if (!w) { try { w = text(label).findOnce(); } catch (e2) {} }
  return !!w;
}

function isHomePage() {
  // 强标记（实习计划 / 实习岗位）：只有首页九宫格有
  var strong = CFG.UI.HOME_STRONG_MARKERS || ["实习计划", "实习岗位"];
  for (var i = 0; i < strong.length; i++) {
    if (existsDescOrText(strong[i])) return true;
  }
  // 弱标记：单个不可靠（「签到」在签到页标题、「日报」在列表页标题也会出现），需 ≥2 个同时命中
  var weak = CFG.UI.HOME_MARKERS || [];
  var hits = 0;
  for (var j = 0; j < weak.length; j++) {
    if (existsDescOrText(weak[j])) hits++;
  }
  return hits >= 2;
}

// 关闭可能出现的弹窗（成功提示、草稿提示、选择框等），避免 back 被弹窗吃掉
function dismissAnyDialog() {
  var labels = ["确定", "取消", "知道了", "完成", "关闭"];
  for (var i = 0; i < labels.length; i++) {
    var w = null;
    try { w = text(labels[i]).findOnce(); } catch (e) {}
    if (!w) { try { w = desc(labels[i]).findOnce(); } catch (e) {} }
    if (w) {
      util.log("关闭弹窗: " + labels[i]);
      var p = util.safe(function () { return w.parent(); }, null);
      var target = (p && util.safe(function () { return p.clickable(); }, false)) ? p : w;
      util.doClick(target);
      util.nap(600);
      return true;
    }
  }
  return false;
}

function goHome() {
  if (!util.ensureUnlocked()) return false;
  if (isHomePage()) return true;
  for (var i = 0; i < 6; i++) {
    if (dismissAnyDialog()) { if (isHomePage()) return true; continue; }
    try { back(); } catch (e) {}
    util.nap(500);
    if (isHomePage()) { util.log("goHome: 第 " + (i + 1) + " 次 back 后到首页"); return true; }
  }
  // 兜底：重新启动主 Activity（MainActivity 是首页）
  util.log("goHome: back 未到首页，尝试 launchPackage 重启首页");
  try { app.launchPackage(CFG.APP.PKG); } catch (e) {}
  util.nap(2500);
  dismissAnyDialog();
  if (isHomePage()) { util.log("goHome: launchPackage 后到首页"); return true; }
  return false;
}

function findAddButton(timeout) {
  var end = Date.now() + (timeout || 6000);
  var labels = CFG.UI.REPORT_ADD || ["新增", "添加", "+"];
  var excl = CFG.UI.REPORT_ADD_EXCLUDE || [];
  while (Date.now() < end) {
    for (var i = 0; i < labels.length; i++) {
      var lb = labels[i];
      var sets = [];
      try { sets.push(text(lb).find()); } catch (e) {}
      try { sets.push(textContains(lb).find()); } catch (e) {}
      try { sets.push(desc(lb).find()); } catch (e) {}
      try { sets.push(descContains(lb).find()); } catch (e) {}
      for (var s = 0; s < sets.length; s++) {
        var uc = sets[s];
        if (!uc) continue;
        var n = util.safe(function () { return uc.size(); }, 0);
        for (var j = 0; j < n; j++) {
          var w = util.safe(function () { return uc.get(j); }, null);
          if (!w) continue;
          var t = (util.safe(function () { return w.text(); }, "") || "") +
                  (util.safe(function () { return w.contentDescription(); }, "") || "");
          if (isExcluded(t, excl)) continue;
          if (util.safe(function () { return w.clickable(); }, false)) return w;
          var p = util.safe(function () { return w.parent(); }, null);
          if (p && util.safe(function () { return p.clickable(); }, false)) return p;
        }
      }
    }
    util.nap(300);
  }
  return null;
}

// 列表页右上角的 + 按钮：实测是 ImageView，desc=null，clickable=true，bounds 1126,165,1210,249
// 没有文字可匹配，只能按位置找：屏幕右上角、宽度较小的可点击 View/ImageView
function findTopRightAdd(timeout) {
  var end = Date.now() + (timeout || 4000);
  var wd = 1260, ht = 2800;
  try { wd = device.width; ht = device.height; } catch (e) {}
  while (Date.now() < end) {
    var names = ["android.widget.ImageView", "android.view.View"];
    for (var k = 0; k < names.length; k++) {
      var uc = util.safe(function () { return className(names[k]).find(); }, null);
      if (!uc) continue;
      var n = util.safe(function () { return uc.size(); }, 0);
      for (var i = 0; i < n; i++) {
        var w = util.safe(function () { return uc.get(i); }, null);
        if (!w) continue;
        if (!util.safe(function () { return w.clickable(); }, false)) continue;
        var b = util.safe(function () { return w.bounds(); }, null);
        if (!b) continue;
        var bw = b.right - b.left;
        if (bw > wd * 0.3) continue;         // 排除整行标题那种大块
        if (b.right < wd * 0.85) continue;   // 必须在屏幕右侧
        if (b.top > ht * 0.15) continue;     // 必须在顶部
        return w;
      }
    }
    util.nap(300);
  }
  return null;
}

function dismissDraftDialog(timeout) {
  var end = Date.now() + (timeout || 4000);
  var hints = CFG.UI.DRAFT_DIALOG_HINTS || ["草稿"];
  while (Date.now() < end) {
    for (var i = 0; i < hints.length; i++) {
      var w = util.safe(function () { return textContains(hints[i]).findOnce(); }, null) ||
              util.safe(function () { return descContains(hints[i]).findOnce(); }, null);
      if (w) {
        util.log("检测到草稿提示框，点取消（从空白表单重新填写）");
        if (!util.clickLabels(CFG.UI.DRAFT_DIALOG_CANCEL || ["取消"], 2000)) {
          if (!util.clickLabels(CFG.UI.DRAFT_DIALOG_OK || ["确定"], 2000)) {
            try { back(); } catch (e) {}
          }
        }
        util.nap(800);
        return true;
      }
    }
    util.nap(300);
  }
  return false;
}

function doReport(type, content, title) {
  util.log("执行 " + type + " 提交动作");
  ensureApp();
  util.nap(1500);

  // 1) 回首页，再点九宫格入口；找不到入口就重新回首页再试
  //    （之前 isHomePage 被「签到」误判，导致停在签到页却以为在首页）
  var navOk = false;
  for (var g = 0; g < 3; g++) {
    if (!goHome()) { util.log("第 " + (g + 1) + " 轮回首页失败"); continue; }
    if (util.clickLabels(CFG.UI.NAV[type], 5000)) { navOk = true; break; }
    util.log("第 " + (g + 1) + " 轮未找到首页「" + type + "」入口，重新回首页重试");
    util.nap(800);
  }
  if (!navOk) throw new Error("未找到首页「" + type + "」入口");
  util.log("阶段: 已点首页「" + type + "」入口");

  // 2) 等离开首页进入列表页（离开首页才说明入口点击生效）
  var leftHome = false;
  for (var lw = 0; lw < 10; lw++) {
    util.nap(400);
    if (!isHomePage()) { leftHome = true; break; }
  }
  util.log("阶段: 列表页确认: " + (leftHome ? "已离开首页" : "仍在首页（入口未生效）"));
  if (!leftHome) throw new Error("点击「" + type + "」入口后仍停在首页");

  // 3) 列表页右上角 +（先按文字找，没有文字就按右上角位置找）
  var add = findAddButton(2000);
  if (!add) add = findTopRightAdd(3000);
  if (!add) throw new Error("未找到列表页新增按钮（+）");
  util.sleepRandom();
  util.doClick(add);
  util.log("阶段: 已点列表页 +");
  util.nap(1500);

  // 3.5) 上次有未提交草稿时会弹「是否打开草稿」提示框，点取消从空白表单填写
  dismissDraftDialog(2500);
  dismissAnyDialog();
  util.nap(600);

  // 4) 新增页：小输入框=标题，大输入框=内容。
  //    注意：填长文本/点击内容框后页面会滚动甚至进入全屏编辑页（只剩 1 个 EditText），
  //    原来的「按初始序号读回」会读空导致误判输入失败；统一改为 freshFields 现查按面积选字段。
  var eds = [];
  for (var wt = 0; wt < 12; wt++) {
    eds = freshFields();
    if (eds.length >= 1) break;
    if (wt === 3) dismissAnyDialog();   // 中途可能弹窗挡住
    util.nap(500);
  }
  util.log("新增页 EditText 数量: " + eds.length);
  if (eds.length === 0) throw new Error("未找到可编辑输入框（未进入新增页或弹窗未关闭）");
  if (title && eds.length >= 2) {
    if (!fillField("title", title)) util.log("  标题填写未确认成功（继续尝试正文）");
  }
  if (!fillField("content", content)) throw new Error("内容输入失败");
  util.nap(400);

  var fresh = freshFields();
  var lens = [];
  for (var li = 0; li < fresh.length; li++) lens.push(fieldText(fresh[li]).length);
  util.log("填写后各输入框长度: " + lens.join(", "));

  // 5) 提交
  util.log("阶段: 进入提交");
  var ok = false;
  try {
    ok = submit();
  } catch (e) {
    util.log("submit 抛异常: " + e);
    throw e;
  }
  if (!ok) {
    util.log(type + " 提交校验: 未捕获回执，判定本轮失败（将重试）");
    throw new Error("提交后未捕获成功回执");
  }
  util.log(type + " 提交校验: 成功");
  // 不再额外 goHome()：main.tick 跑完本轮会统一 goDesktop() 回桌面；
  // 下一轮任务开始时会自己 goHome()，省掉「提交→回首页→回桌面」的多余跳转与等待
  return true;
}

module.exports = { doCheckin: doCheckin, doReport: doReport, ensureApp: ensureApp, pickEditText: pickEditText };
