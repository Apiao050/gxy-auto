// 解锁测试：运行后请立即按电源键锁屏，3 秒后自动测试点亮 + 上滑 + PIN 解锁
var CFG = require("../config.js");
var util = require("../util.js");

util.ensureDirs();
util.log("=== 解锁测试开始，3 秒后开始，请现在按电源键锁屏 ===");
try { toast("请立即按电源键锁屏，3 秒后测试自动解锁"); } catch (e) {}

util.nap(3000);

var ok = util.wake();
util.log("解锁测试结果: " + (ok ? "成功（已解锁）" : "失败（未解锁，看 run.log）"));
try { toast(ok ? "自动解锁成功" : "自动解锁失败，看 run.log"); } catch (e) {}
