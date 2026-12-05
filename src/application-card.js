const path = require("node:path");
const fs = require("node:fs");
const { createCanvas, GlobalFonts, loadImage } = require("@napi-rs/canvas");

const WIDTH = 900;
const PAD_LEFT = 64;
const PAD_RIGHT = 48;
const PAD_TOP = 40;
const PAD_BOTTOM = 34;
const CONTENT_WIDTH = WIDTH - PAD_LEFT - PAD_RIGHT;
const GAP = 18;

const FONT_DIR = path.join(__dirname, "..", "assets", "fonts");
const FONT_REGULAR_PATH = path.join(FONT_DIR, "DejaVuSans.ttf");
const FONT_BOLD_PATH = path.join(FONT_DIR, "DejaVuSans-Bold.ttf");

let regularFamily = "sans-serif";
let boldFamily = "sans-serif";

try {
  if (fs.existsSync(FONT_REGULAR_PATH)) {
    GlobalFonts.registerFromPath(FONT_REGULAR_PATH, "CardSans");
    regularFamily = "CardSans";
  }

  if (fs.existsSync(FONT_BOLD_PATH)) {
    GlobalFonts.registerFromPath(FONT_BOLD_PATH, "CardSansBold");
    boldFamily = "CardSansBold";
  } else if (regularFamily === "CardSans") {
    boldFamily = "CardSans";
  }
} catch (error) {
  regularFamily = "sans-serif";
  boldFamily = "sans-serif";
}

const FONTS = {
  name: `700 40px ${boldFamily}`,
  sub: `400 19px ${regularFamily}`,
  pill: `700 20px ${boldFamily}`,
  label: `400 15px ${regularFamily}`,
  tileValue: `700 24px ${boldFamily}`,
  body: `400 21px ${regularFamily}`,
  footer: `400 18px ${regularFamily}`,
  footerStrong: `700 18px ${boldFamily}`,
  initials: `700 42px ${boldFamily}`
};

const STATUS = {
  open: { label: "Ожидает", color: "#e8c766", fill: "rgba(232,199,102,0.13)", border: "rgba(232,199,102,0.45)" },
  in_review: { label: "На рассмотрении", color: "#8fb4ff", fill: "rgba(88,101,242,0.16)", border: "rgba(120,140,255,0.5)" },
  accepted: { label: "Принята", color: "#46e08e", fill: "rgba(46,204,113,0.14)", border: "rgba(46,204,113,0.45)" },
  rejected: { label: "Отклонена", color: "#ff7a70", fill: "rgba(231,76,60,0.15)", border: "rgba(231,76,60,0.45)" },
  closed: { label: "Закрыта", color: "#a9b2c1", fill: "rgba(149,165,166,0.14)", border: "rgba(149,165,166,0.4)" }
};

const measureCanvas = createCanvas(16, 16);
const measureCtx = measureCanvas.getContext("2d");

function applicationNumber(application) {
  return String(application.number || application.id || 0).padStart(3, "0");
}

function formatDate(value, timezone) {
  if (!value) {
    return "";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return new Intl.DateTimeFormat("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: timezone || "Asia/Yekaterinburg"
  }).format(date);
}

function measureWidth(font, text) {
  measureCtx.font = font;
  return measureCtx.measureText(String(text)).width;
}

function wrapLines(text, font, maxWidth, maxLines) {
  measureCtx.font = font;
  const paragraphs = String(text || "").replace(/\r\n/g, "\n").split("\n");
  const lines = [];

  for (const paragraph of paragraphs) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (!words.length) {
      lines.push("");
      continue;
    }

    let current = words.shift();

    for (const word of words) {
      const candidate = `${current} ${word}`;
      if (measureCtx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = word;
      }
    }

    lines.push(current);
  }

  if (!maxLines || lines.length <= maxLines) {
    return lines;
  }

  const trimmed = lines.slice(0, maxLines);
  let last = trimmed[maxLines - 1];

  while (last.length > 1 && measureCtx.measureText(`${last}…`).width > maxWidth) {
    last = last.slice(0, -1);
  }

  trimmed[maxLines - 1] = `${last.trimEnd()}…`;
  return trimmed;
}

function lineHeight(fontSize, ratio) {
  return Math.round(fontSize * ratio);
}

function drawRoundedRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.arcTo(x + width, y, x + width, y + r, r);
  ctx.lineTo(x + width, y + height - r);
  ctx.arcTo(x + width, y + height, x + width - r, y + height, r);
  ctx.lineTo(x + r, y + height);
  ctx.arcTo(x, y + height, x, y + height - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

async function loadAvatar(url) {
  if (!url) {
    return null;
  }

  try {
    const response = await fetch(url);
    if (!response.ok) {
      return null;
    }

    const buffer = Buffer.from(await response.arrayBuffer());
    return await loadImage(buffer);
  } catch (error) {
    return null;
  }
}

function initialsOf(name) {
  const parts = String(name || "").replace(/[^\p{L}\p{N}\s]/gu, " ").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) {
    return "?";
  }

  return parts.slice(0, 2).map((part) => part[0].toUpperCase()).join("");
}

async function renderApplicationCard({ application, user = null, familyName = "Мироновы Famq", timezone = "Asia/Yekaterinburg", reviewerName = null }) {
  const answers = application.answers || {};
  const number = applicationNumber(application);
  const status = STATUS[application.status] || STATUS.open;
  const rawNickname = String(answers.nickname || "").trim();
  const gameNickname = rawNickname.split("|")[0].trim();
  const nickname = gameNickname || rawNickname || (user ? user.username : "Кандидат");
  const avatar = await loadAvatar(
    user && typeof user.displayAvatarURL === "function"
      ? user.displayAvatarURL({ extension: "png", size: 128 })
      : null
  );

  const tiles = [
    { label: "ВОЗРАСТ", value: String(answers.age || "—").trim() },
    { label: "ОНЛАЙН", value: String(answers.online || "—").trim() },
    { label: "НИК В ИГРЕ", value: String(answers.nickname || "—").trim() }
  ];

  const tileWidth = Math.floor((CONTENT_WIDTH - GAP * 2) / 3);
  const tileInnerWidth = tileWidth - 44;
  const tileValueLine = lineHeight(24, 1.35);

  const tileHeights = tiles.map((tile) => {
    const lines = wrapLines(tile.value, FONTS.tileValue, tileInnerWidth, 3);
    return 18 + 20 + 10 + lines.length * tileValueLine + 18;
  });
  const statsHeight = Math.max(...tileHeights);

  const blocks = [
    { label: "ОПЫТ / ПРОШЛЫЕ СЕМЬИ", text: answers.experience },
    { label: "ПОЧЕМУ ИМЕННО МЫ", text: answers.reason }
  ].map((block) => {
    const lines = wrapLines(block.text || "—", FONTS.body, CONTENT_WIDTH - 40, 0);
    const bodyHeight = 16 + lines.length * lineHeight(21, 1.5) + 16;
    return { ...block, lines, height: bodyHeight };
  });

  let cursor = PAD_TOP;
  const headerTop = cursor;
  const headerHeight = 104;
  cursor = headerTop + headerHeight + 30;
  const dividerY = cursor;
  cursor += 47;
  const statsTop = cursor;
  cursor += statsHeight;

  const blockOffsets = blocks.map((block) => {
    cursor += 26;
    const labelY = cursor;
    const boxTop = labelY + 20 + 10;
    cursor = boxTop + block.height;
    return { labelY, boxTop };
  });

  cursor += 30;
  const footerLineY = cursor;
  cursor += 20 + 22 + PAD_BOTTOM;

  const height = Math.ceil(cursor);
  const canvas = createCanvas(WIDTH, height);
  const ctx = canvas.getContext("2d");

  const background = ctx.createLinearGradient(0, 0, WIDTH, height);
  background.addColorStop(0, "#14171d");
  background.addColorStop(1, "#0d0f13");
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, WIDTH, height);

  const goldGlow = ctx.createRadialGradient(WIDTH * 0.88, -40, 20, WIDTH * 0.88, -40, 520);
  goldGlow.addColorStop(0, "rgba(212,166,42,0.16)");
  goldGlow.addColorStop(1, "rgba(212,166,42,0)");
  ctx.fillStyle = goldGlow;
  ctx.fillRect(0, 0, WIDTH, height);

  const blueGlow = ctx.createRadialGradient(-30, height * 0.95, 20, -30, height * 0.95, 480);
  blueGlow.addColorStop(0, "rgba(88,101,242,0.14)");
  blueGlow.addColorStop(1, "rgba(88,101,242,0)");
  ctx.fillStyle = blueGlow;
  ctx.fillRect(0, 0, WIDTH, height);

  const stripe = ctx.createLinearGradient(0, 0, 0, height);
  stripe.addColorStop(0, "#e8c766");
  stripe.addColorStop(0.55, "#a97c14");
  stripe.addColorStop(1, "#6d5010");
  ctx.fillStyle = stripe;
  ctx.fillRect(0, 0, 10, height);

  ctx.strokeStyle = "#23272f";
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, WIDTH - 1, height - 1);

  const avatarX = PAD_LEFT;
  const avatarY = headerTop;
  const avatarSize = headerHeight;

  if (avatar) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(avatarX + avatarSize / 2, avatarY + avatarSize / 2, avatarSize / 2, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(avatar, avatarX, avatarY, avatarSize, avatarSize);
    ctx.restore();
  } else {
    const avatarGradient = ctx.createLinearGradient(avatarX, avatarY, avatarX + avatarSize, avatarY + avatarSize);
    avatarGradient.addColorStop(0, "#6b7cff");
    avatarGradient.addColorStop(1, "#3b47b8");
    ctx.fillStyle = avatarGradient;
    ctx.beginPath();
    ctx.arc(avatarX + avatarSize / 2, avatarY + avatarSize / 2, avatarSize / 2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#ffffff";
    ctx.font = FONTS.initials;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(initialsOf(nickname), avatarX + avatarSize / 2, avatarY + avatarSize / 2 + 2);
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
  }

  ctx.strokeStyle = "rgba(212,166,42,0.55)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(avatarX + avatarSize / 2, avatarY + avatarSize / 2, avatarSize / 2 + 1.5, 0, Math.PI * 2);
  ctx.stroke();

  const textX = avatarX + avatarSize + 26;
  const pillWidth = Math.ceil(measureWidth(FONTS.pill, status.label)) + 44;
  const pillHeight = 50;
  const pillRight = WIDTH - PAD_RIGHT;
  const textMaxWidth = pillRight - pillWidth - textX - 24;

  ctx.font = FONTS.name;
  ctx.fillStyle = "#f2f5fa";
  ctx.textBaseline = "top";
  const nameLines = wrapLines(nickname, FONTS.name, textMaxWidth, 1);
  ctx.fillText(nameLines[0], textX, avatarY + 6);

  ctx.font = FONTS.sub;
  ctx.fillStyle = "#98a2b3";
  ctx.fillText(`Заявка #${number} • ${familyName}`, textX, avatarY + 62);

  const pillX = pillRight - pillWidth;
  const pillY = avatarY + (headerHeight - pillHeight) / 2;
  drawRoundedRect(ctx, pillX, pillY, pillWidth, pillHeight, pillHeight / 2);
  ctx.fillStyle = status.fill;
  ctx.fill();
  ctx.strokeStyle = status.border;
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.font = FONTS.pill;
  ctx.fillStyle = status.color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(status.label, pillX + pillWidth / 2, pillY + pillHeight / 2 + 1);
  ctx.textAlign = "left";
  ctx.textBaseline = "top";

  const divider = ctx.createLinearGradient(PAD_LEFT, 0, PAD_LEFT + CONTENT_WIDTH, 0);
  divider.addColorStop(0, "#2a2f39");
  divider.addColorStop(1, "rgba(42,47,57,0)");
  ctx.fillStyle = divider;
  ctx.fillRect(PAD_LEFT, dividerY, CONTENT_WIDTH, 1);

  tiles.forEach((tile, index) => {
    const x = PAD_LEFT + index * (tileWidth + GAP);
    drawRoundedRect(ctx, x, statsTop, tileWidth, statsHeight, 16);
    ctx.fillStyle = "#151922";
    ctx.fill();
    ctx.strokeStyle = "#232a36";
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.font = FONTS.label;
    ctx.fillStyle = "#8b95a7";
    ctx.fillText(tile.label, x + 22, statsTop + 18);

    const lines = wrapLines(tile.value, FONTS.tileValue, tileInnerWidth, 3);
    ctx.font = FONTS.tileValue;
    ctx.fillStyle = "#f2f5fa";
    lines.forEach((line, lineIndex) => {
      ctx.fillText(line, x + 22, statsTop + 18 + 20 + 10 + lineIndex * tileValueLine);
    });
  });

  blocks.forEach((block, index) => {
    const { labelY, boxTop } = blockOffsets[index];

    ctx.font = FONTS.label;
    ctx.fillStyle = "#8b95a7";
    ctx.fillText(block.label, PAD_LEFT, labelY);

    drawRoundedRect(ctx, PAD_LEFT, boxTop, CONTENT_WIDTH, block.height, 14);
    ctx.fillStyle = "#12151c";
    ctx.fill();
    ctx.strokeStyle = "#202634";
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.font = FONTS.body;
    ctx.fillStyle = "#dfe5ee";
    const bodyLine = lineHeight(21, 1.5);
    block.lines.forEach((line, lineIndex) => {
      ctx.fillText(line, PAD_LEFT + 20, boxTop + 16 + lineIndex * bodyLine);
    });
  });

  ctx.fillStyle = "#1e232c";
  ctx.fillRect(PAD_LEFT, footerLineY, CONTENT_WIDTH, 1);

  const footerTextY = footerLineY + 20;
  ctx.font = FONTS.footerStrong;
  ctx.fillStyle = "#b9922f";
  ctx.fillText(familyName, PAD_LEFT, footerTextY);

  const dateText = formatDate(application.closedAt || application.createdAt, timezone);
  const footerParts = [dateText, status.label, reviewerName ? `@${reviewerName}` : null].filter(Boolean);
  const footerRight = footerParts.join(" • ");

  ctx.font = FONTS.footer;
  ctx.fillStyle = "#7d8798";
  const footerRightWidth = measureWidth(FONTS.footer, footerRight);
  ctx.fillText(footerRight, WIDTH - PAD_RIGHT - footerRightWidth, footerTextY);

  return canvas.toBuffer("image/png");
}

module.exports = { renderApplicationCard, applicationNumber };
