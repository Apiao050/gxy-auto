// 只清除 weekly 的完成标记（用于补交本期周报），不动 daily/monthly/checkin
var CFG = require("../config.js");
var util = require("../util.js");
var sch = require("../scheduler.js");

util.ensureDirs();
var st = sch.loadState();
util.log("重置前 state=" + JSON.stringify(st));
delete st.weekly;
sch.saveState(st);
util.log("已清除 weekly 标记，重置后 state=" + JSON.stringify(st));
try { toast("已清除 weekly 标记"); } catch (e) {}
