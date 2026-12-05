const { createCanvas, loadImage } = require("@napi-rs/canvas");
const fs = require("node:fs");
(async () => {
  for (const name of ["panel-banner", "panel-logo"]) {
    const img = await loadImage(fs.readFileSync(`E:/mironovy_bot/assets/${name}.png`));
    const scale = 560 / Math.max(img.width, img.height);
    const w = Math.round(img.width * scale), h = Math.round(img.height * scale);
    const c = createCanvas(w, h);
    const ctx = c.getContext("2d");
    ctx.drawImage(img, 0, 0, w, h);
    fs.writeFileSync(`E:/mironovy_bot/scripts/${name}-small.jpg`, c.toBuffer("image/jpeg", 85));
    console.log(name, w, h);
  }
})();
