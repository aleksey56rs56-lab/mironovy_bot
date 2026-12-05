const { createCanvas, GlobalFonts } = require("@napi-rs/canvas");
const path = require("node:path");
GlobalFonts.registerFromPath("E:/mironovy_bot/assets/fonts/Inter-SemiBold.ttf", "InterSemiBold");
const c = createCanvas(400, 100);
const ctx = c.getContext("2d");
ctx.font = "600 12px InterSemiBold";
const chars = [..."ВОЗРАСТ"];
let total = 0;
for (const ch of chars) { const w = ctx.measureText(ch).width; total += w; }
console.log("plain:", ctx.measureText("ВОЗРАСТ").width, "sum chars:", total);
console.log("per char:", chars.map((ch) => ctx.measureText(ch).width.toFixed(1)).join(", "));
