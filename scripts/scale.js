const { createCanvas, loadImage } = require("@napi-rs/canvas");
const fs = require("node:fs");
(async () => {
  const img = await loadImage(fs.readFileSync("E:/mironovy_bot/scripts/card-open.png"));
  const w = 330, h = Math.round(img.height * w / img.width);
  const c = createCanvas(w, h);
  const ctx = c.getContext("2d");
  ctx.drawImage(img, 0, 0, w, h);
  fs.writeFileSync("E:/mironovy_bot/scripts/card-discord-scale.png", c.toBuffer("image/png"));
  console.log("scaled", w, h);
})();
