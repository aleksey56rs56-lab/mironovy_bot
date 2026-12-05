const path = require("node:path");
const fs = require("node:fs");
const { createCanvas, GlobalFonts, loadImage } = require("@napi-rs/canvas");

const WIDTH = 900;
const PAD_X = 32;
const CONTENT_X = PAD_X;
const CONTENT_WIDTH = WIDTH - PAD_X * 2;
const TILE_GAP = 14;

const FONT_DIR = path.join(__dirname, "..", "assets", "fonts");
const LOGO_PATH = path.join(__dirname, "..", "assets", "panel-logo.png");

const FONT_CANDIDATES = {
  regular: [
    { file: "Inter-Regular.ttf", family: "InterRegular" },
    { file: "DejaVuSans.ttf", family: "DejaVuSans" }
  ],
  medium: [
    { file: "Inter-Medium.ttf", family: "InterMedium" },
    { file: "Inter-Regular.ttf", family: "InterRegular" },
    { file: "DejaVuSans.ttf", family: "DejaVuSans" }
  ],
  semibold: [
    { file: "Inter-SemiBold.ttf", family: "InterSemiBold" },
    { file: "Inter-Medium.ttf", family: "InterMedium" },
    { file: "DejaVuSans-Bold.ttf", family: "DejaVuSansBold" }
  ],
  bold: [
    { file: "Inter-Bold.ttf", family: "InterBold" },
    { file: "Inter-SemiBold.ttf", family: "InterSemiBold" },
    { file: "DejaVuSans-Bold.ttf", family: "DejaVuSansBold" }
  ]
};

const registered = new Map();

function resolveFamily(kind) {
  if (registered.has(kind)) {
    return registered.get(kind);
  }

  let family = "sans-serif";

  for (const candidate of FONT_CANDIDATES[kind]) {
    const filePath = path.join(FONT_DIR, candidate.file);
    if (!fs.existsSync(filePath)) {
      continue;
    }

    try {
      GlobalFonts.registerFromPath(filePath, candidate.family);
      family = candidate.family;
      break;
    } catch (error) {
      continue;
    }
  }

  registered.set(kind, family);
  return family;
}

const regular = resolveFamily("regular");
const medium = resolveFamily("medium");
const semibold = resolveFamily("semibold");
const bold = resolveFamily("bold");

const FONTS = {
  name: `800 40px ${bold}`,
  sub: `400 18px ${regular}`,
  pill: `700 15px ${bold}`,
  label: `600 12px ${semibold}`,
  value: `600 22px ${semibold}`,
  body: `400 19px ${regular}`,
  footer: `600 14px ${semibold}`,
  footerStrong: `800 15px ${bold}`,
  initials: `700 34px ${bold}`
};

const COLORS = {
  value: "#f5f8fc",
  body: "#dbe2ea",
  label: "#8792a0",
  footer: "#77828f",
  subtitle: "#93a0ae",
  hairline: "rgba(255,255,255,0.07)",
  boxBg: "rgba(255,255,255,0.035)",
  boxBorder: "rgba(255,255,255,0.09)",
  cardBorder: "rgba(255,255,255,0.10)"
};

const STATUS = {
  open: { label: "Ожидает", accent: "#e8c766" },
  in_review: { label: "На рассмотрении", accent: "#8ea2ff" },
  accepted: { label: "Принята", accent: "#46e08e" },
  rejected: { label: "Отклонена", accent: "#ff7a70" },
  closed: { label: "Закрыта", accent: "#9aa6b6" }
};

const measureCanvas = createCanvas(16, 16);
const measureCtx = measureCanvas.getContext("2d");

let logoImage = null;
let logoChecked = false;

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

function trackedWidth(font, text, tracking) {
  measureCtx.font = font;
  let width = 0;
  for (const char of String(text)) {
    width += measureCtx.measureText(char).width + tracking;
  }
  return Math.max(0, width - tracking);
}

function drawTracked(ctx, text, x, y, tracking) {
  let cursor = x;
  for (const char of String(text)) {
    ctx.fillText(char, cursor, y);
    cursor += ctx.measureText(char).width + tracking;
  }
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

function chromeGradient(ctx, x, y, height) {
  const gradient = ctx.createLinearGradient(x, y, x, y + height);
  gradient.addColorStop(0, "#ffffff");
  gradient.addColorStop(0.34, "#e6ebf0");
  gradient.addColorStop(0.62, "#9aa3ad");
  gradient.addColorStop(0.86, "#d6dde4");
  gradient.addColorStop(1, "#7d8792");
  return gradient;
}

function drawCrown(ctx, x, y, width, color) {
  const scale = width / 26;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.7;
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(2, 17);
  ctx.lineTo(24, 17);
  ctx.moveTo(3, 6);
  ctx.lineTo(8, 10);
  ctx.lineTo(13, 4);
  ctx.lineTo(18, 10);
  ctx.lineTo(23, 6);
  ctx.lineTo(20.6, 15);
  ctx.lineTo(5.4, 15);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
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

async function loadLogo() {
  if (logoChecked) {
    return logoImage;
  }

  logoChecked = true;

  try {
    if (fs.existsSync(LOGO_PATH)) {
      logoImage = await loadImage(fs.readFileSync(LOGO_PATH));
    }
  } catch (error) {
    logoImage = null;
  }

  return logoImage;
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
      ? user.displayAvatarURL({ extension: "png", size: 256 })
      : null
  );

  const tiles = [
    { label: "Возраст", value: String(answers.age || "—").trim() },
    { label: "Онлайн", value: String(answers.online || "—").trim() },
    { label: "Ник в игре", value: String(answers.nickname || "—").trim() }
  ];

  const tileWidth = Math.floor((CONTENT_WIDTH - TILE_GAP * 2) / 3);
  const tileInnerWidth = tileWidth - 36;
  const valueLine = 30;

  const tileLines = tiles.map((tile) => wrapLines(tile.value, FONTS.value, tileInnerWidth, 3));
  const tileHeight = Math.max(...tileLines.map((lines) => 18 + 14 + 6 + lines.length * valueLine + 16));

  const blocks = [
    { label: "Опыт / прошлые семьи", text: answers.experience },
    { label: "Почему именно мы", text: answers.reason }
  ].map((block) => {
    const lines = wrapLines(block.text || "—", FONTS.body, CONTENT_WIDTH - 40, 0);
    return { ...block, lines, boxHeight: 18 + lines.length * 30 + 18 };
  });

  const headerTop = 30;
  const avatarSize = 96;
  const tilesTop = headerTop + avatarSize + 26;

  let cursor = tilesTop + tileHeight;

  const blockOffsets = blocks.map((block) => {
    cursor += 24;
    const labelY = cursor;
    const boxTop = labelY + 18 + 10;
    cursor = boxTop + block.boxHeight;
    return { labelY, boxTop };
  });

  cursor += 26;
  const footerLineY = cursor;
  cursor += 1 + 18 + 20 + 24;

  const height = Math.ceil(cursor);
  const canvas = createCanvas(WIDTH, height);
  const ctx = canvas.getContext("2d");
  ctx.textBaseline = "top";
  ctx.textAlign = "left";

  const base = ctx.createLinearGradient(0, 0, WIDTH, height);
  base.addColorStop(0, "#101318");
  base.addColorStop(0.55, "#0a0c10");
  base.addColorStop(1, "#07080b");
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, WIDTH, height);

  const glowTop = ctx.createRadialGradient(WIDTH * 0.18, -60, 10, WIDTH * 0.18, -60, 560);
  glowTop.addColorStop(0, "rgba(180,196,212,0.11)");
  glowTop.addColorStop(1, "rgba(180,196,212,0)");
  ctx.fillStyle = glowTop;
  ctx.fillRect(0, 0, WIDTH, height);

  const glowSide = ctx.createRadialGradient(WIDTH * 1.02, 60, 10, WIDTH * 1.02, 60, 480);
  glowSide.addColorStop(0, "rgba(150,166,184,0.09)");
  glowSide.addColorStop(1, "rgba(150,166,184,0)");
  ctx.fillStyle = glowSide;
  ctx.fillRect(0, 0, WIDTH, height);

  const logo = await loadLogo();
  if (logo) {
    ctx.save();
    ctx.globalAlpha = 0.05;
    const size = 460;
    ctx.beginPath();
    ctx.arc(WIDTH - 110, height - 70, size / 2, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(logo, WIDTH - 110 - size / 2, height - 70 - size / 2, size, size);
    ctx.restore();
  }

  ctx.strokeStyle = COLORS.cardBorder;
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, WIDTH - 1, height - 1);

  const avatarX = CONTENT_X;
  const avatarY = headerTop;
  const avatarCx = avatarX + avatarSize / 2;
  const avatarCy = avatarY + avatarSize / 2;

  ctx.save();
  ctx.beginPath();
  ctx.arc(avatarCx, avatarCy, avatarSize / 2, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();

  if (avatar) {
    ctx.drawImage(avatar, avatarX, avatarY, avatarSize, avatarSize);
  } else {
    const avatarFill = ctx.createLinearGradient(avatarX, avatarY, avatarX + avatarSize, avatarY + avatarSize);
    avatarFill.addColorStop(0, "#2a3038");
    avatarFill.addColorStop(1, "#14181d");
    ctx.fillStyle = avatarFill;
    ctx.fillRect(avatarX, avatarY, avatarSize, avatarSize);

    ctx.fillStyle = "#dfe6ee";
    ctx.font = FONTS.initials;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(initialsOf(nickname), avatarCx, avatarCy + 1);
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
  }

  ctx.restore();

  ctx.strokeStyle = "rgba(255,255,255,0.20)";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(avatarCx, avatarCy, avatarSize / 2 - 0.7, 0, Math.PI * 2);
  ctx.stroke();

  const pillText = status.label.toUpperCase();
  const pillTextWidth = trackedWidth(FONTS.pill, pillText, 1.2);
  const pillHeight = 40;
  const pillWidth = 20 + 8 + 10 + pillTextWidth + 20;
  const pillX = WIDTH - PAD_X - pillWidth;
  const pillY = headerTop + (avatarSize - pillHeight) / 2;

  drawRoundedRect(ctx, pillX, pillY, pillWidth, pillHeight, 10);
  const pillFill = ctx.createLinearGradient(pillX, pillY, pillX, pillY + pillHeight);
  pillFill.addColorStop(0, `${status.accent}22`);
  pillFill.addColorStop(1, "rgba(255,255,255,0.02)");
  ctx.fillStyle = pillFill;
  ctx.fill();
  ctx.strokeStyle = `${status.accent}66`;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(pillX + 20 + 4, pillY + pillHeight / 2, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = status.accent;
  ctx.fill();

  ctx.font = FONTS.pill;
  ctx.fillStyle = status.accent;
  ctx.textBaseline = "middle";
  drawTracked(ctx, pillText, pillX + 20 + 8 + 10, pillY + pillHeight / 2 + 1, 1.2);
  ctx.textBaseline = "top";

  const textX = avatarX + avatarSize + 22;
  const nameMaxWidth = pillX - textX - 24;

  drawCrown(ctx, textX, headerTop + 16, 26, "#cfd6de");

  ctx.font = FONTS.name;
  ctx.fillStyle = chromeGradient(ctx, textX, headerTop + 12, 38);
  const nameLines = wrapLines(nickname.toUpperCase(), FONTS.name, nameMaxWidth - 36, 1);
  ctx.fillText(nameLines[0], textX + 36, headerTop + 12);

  ctx.font = FONTS.sub;
  ctx.fillStyle = COLORS.subtitle;
  ctx.fillText(`Заявка #${number} · ${familyName}`, textX + 36, headerTop + 62);

  tiles.forEach((tile, index) => {
    const x = CONTENT_X + index * (tileWidth + TILE_GAP);

    drawRoundedRect(ctx, x, tilesTop, tileWidth, tileHeight, 14);
    ctx.fillStyle = COLORS.boxBg;
    ctx.fill();
    ctx.strokeStyle = COLORS.boxBorder;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.font = FONTS.label;
    ctx.fillStyle = COLORS.label;
    drawTracked(ctx, tile.label.toUpperCase(), x + 18, tilesTop + 18, 1.6);

    ctx.font = FONTS.value;
    ctx.fillStyle = COLORS.value;
    tileLines[index].forEach((line, lineIndex) => {
      ctx.fillText(line, x + 18, tilesTop + 18 + 14 + 6 + lineIndex * valueLine);
    });
  });

  blocks.forEach((block, index) => {
    const { labelY, boxTop } = blockOffsets[index];

    ctx.font = FONTS.label;
    ctx.fillStyle = COLORS.label;
    drawTracked(ctx, block.label.toUpperCase(), CONTENT_X, labelY, 1.6);

    drawRoundedRect(ctx, CONTENT_X, boxTop, CONTENT_WIDTH, block.boxHeight, 14);
    ctx.fillStyle = COLORS.boxBg;
    ctx.fill();
    ctx.strokeStyle = COLORS.boxBorder;
    ctx.lineWidth = 1;
    ctx.stroke();

    const accent = ctx.createLinearGradient(CONTENT_X, boxTop, CONTENT_X, boxTop + block.boxHeight);
    accent.addColorStop(0, "rgba(240,246,252,0.55)");
    accent.addColorStop(1, "rgba(240,246,252,0)");
    ctx.fillStyle = accent;
    ctx.fillRect(CONTENT_X + 1, boxTop + 14, 2, block.boxHeight - 28);

    ctx.font = FONTS.body;
    ctx.fillStyle = COLORS.body;
    block.lines.forEach((line, lineIndex) => {
      ctx.fillText(line, CONTENT_X + 20, boxTop + 18 + lineIndex * 30);
    });
  });

  ctx.fillStyle = COLORS.hairline;
  ctx.fillRect(CONTENT_X, footerLineY, CONTENT_WIDTH, 1);

  const footerTextY = footerLineY + 20;

  drawCrown(ctx, CONTENT_X, footerTextY - 2, 18, "#c9d2dc");
  ctx.font = FONTS.footerStrong;
  ctx.fillStyle = chromeGradient(ctx, CONTENT_X, footerTextY - 2, 16);
  drawTracked(ctx, familyName.toUpperCase(), CONTENT_X + 26, footerTextY, 1.8);

  const dateText = formatDate(application.closedAt || application.createdAt, timezone);
  const footerRight = [dateText, status.label, reviewerName ? `@${reviewerName}` : null].filter(Boolean).join(" · ");
  const footerRightWidth = trackedWidth(FONTS.footer, footerRight, 1.2);

  ctx.font = FONTS.footer;
  ctx.fillStyle = COLORS.footer;
  drawTracked(ctx, footerRight, WIDTH - PAD_X - footerRightWidth, footerTextY, 1.2);

  return canvas.toBuffer("image/jpeg", 92);
}

module.exports = { renderApplicationCard, applicationNumber };
