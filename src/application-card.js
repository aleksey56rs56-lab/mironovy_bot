const path = require("node:path");
const fs = require("node:fs");
const { createCanvas, GlobalFonts, loadImage } = require("@napi-rs/canvas");

const WIDTH = 900;
const PAD_X = 34;
const CONTENT_X = PAD_X;
const CONTENT_WIDTH = WIDTH - PAD_X * 2;
const LABEL_COLUMN = 190;
const LABEL_GAP = 18;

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
  name: `800 36px ${bold}`,
  tagline: `600 10px ${semibold}`,
  topbar: `600 10px ${semibold}`,
  pill: `600 12px ${semibold}`,
  label: `700 12.5px ${bold}`,
  section: `800 13px ${bold}`,
  value: `600 18px ${semibold}`,
  body: `400 16px ${regular}`,
  footer: `600 11px ${semibold}`,
  footerStrong: `800 12px ${bold}`,
  initials: `700 30px ${bold}`
};

const COLORS = {
  text: "#eceff4",
  value: "#f7f9fc",
  valueMuted: "#dde4ec",
  label: "#a3aebb",
  body: "#d3dbe5",
  topbar: "#7b8592",
  footer: "#6f7a86",
  hairline: "rgba(255,255,255,0.07)",
  divider: "rgba(255,255,255,0.09)",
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
  ctx.lineWidth = 1.6 / scale * 1;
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

function drawTick(ctx, x, y, height) {
  const gradient = ctx.createLinearGradient(x, y, x, y + height);
  gradient.addColorStop(0, "#eef3f9");
  gradient.addColorStop(1, "#6f7a86");
  ctx.fillStyle = gradient;
  ctx.fillRect(x, y, 2, height);
}

function drawChip(ctx, x, y, text, font, tracking) {
  const textWidth = trackedWidth(font, text, tracking);
  const height = 30;
  const width = Math.ceil(textWidth) + 36;

  drawRoundedRect(ctx, x, y, width, height, 7);
  ctx.fillStyle = "rgba(255,255,255,0.05)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.18)";
  ctx.lineWidth = 1;
  ctx.stroke();

  const tick = ctx.createLinearGradient(x, y + 7, x, y + height - 7);
  tick.addColorStop(0, "#f6f9fc");
  tick.addColorStop(1, "#7f8b98");
  ctx.fillStyle = tick;
  ctx.fillRect(x + 11, y + 7, 2, height - 14);

  ctx.font = font;
  ctx.fillStyle = "#c6d0db";
  drawTracked(ctx, text, x + 20, y + 9, tracking);

  return width;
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

  const rows = [
    { key: "Возраст", value: String(answers.age || "—").trim() },
    { key: "Онлайн", value: String(answers.online || "—").trim() },
    { key: "Ник в игре", value: rawNickname || "—" }
  ];

  if (reviewerName) {
    rows.push({ key: "Рассматривает", value: `@${reviewerName}`, muted: true });
  }

  if (application.handledBy) {
    const decidedAt = formatDate(application.closedAt, timezone);
    rows.push({
      key: "Решение",
      value: [status.label, decidedAt].filter(Boolean).join(" · ")
    });
  }

  const sections = [
    { title: "Опыт / прошлые семьи", text: answers.experience },
    { title: "Почему именно мы", text: answers.reason }
  ].map((section) => {
    const lines = wrapLines(section.text || "—", FONTS.body, CONTENT_WIDTH - 36, 0);
    return { ...section, lines, height: 30 + 12 + 16 + lines.length * 27 + 16 };
  });

  const topbarHeight = 46;
  const headerTop = topbarHeight + 30;
  const avatarSize = 92;
  const rowsStart = headerTop + avatarSize + 26;

  const rowLayout = rows.map((row) => {
    const lines = wrapLines(row.value, FONTS.value, CONTENT_WIDTH, 4);
    return { ...row, lines, height: 16 + 30 + 12 + lines.length * 28 + 18 };
  });

  let cursor = rowsStart;
  const rowOffsets = rowLayout.map((row) => {
    const top = cursor;
    cursor += row.height;
    return top;
  });

  const sectionOffsets = sections.map((section) => {
    cursor += 24;
    const top = cursor;
    cursor += section.height;
    return top;
  });

  cursor += 26;
  const footerLineY = cursor;
  cursor += 1 + 16 + 16 + 18;

  const height = Math.ceil(cursor);
  const canvas = createCanvas(WIDTH, height);
  const ctx = canvas.getContext("2d");
  ctx.textBaseline = "top";
  ctx.textAlign = "left";

  const base = ctx.createLinearGradient(0, 0, WIDTH, height);
  base.addColorStop(0, "#101318");
  base.addColorStop(0.55, "#080a0d");
  base.addColorStop(1, "#06070a");
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, WIDTH, height);

  const glowTop = ctx.createRadialGradient(WIDTH * 0.2, -40, 10, WIDTH * 0.2, -40, 520);
  glowTop.addColorStop(0, "rgba(180,196,212,0.10)");
  glowTop.addColorStop(1, "rgba(180,196,212,0)");
  ctx.fillStyle = glowTop;
  ctx.fillRect(0, 0, WIDTH, height);

  const glowSide = ctx.createRadialGradient(WIDTH * 1.05, 40, 10, WIDTH * 1.05, 40, 480);
  glowSide.addColorStop(0, "rgba(150,166,184,0.09)");
  glowSide.addColorStop(1, "rgba(150,166,184,0)");
  ctx.fillStyle = glowSide;
  ctx.fillRect(0, 0, WIDTH, height);

  const glowBottom = ctx.createRadialGradient(WIDTH * 0.5, height * 1.18, 10, WIDTH * 0.5, height * 1.18, 520);
  glowBottom.addColorStop(0, "rgba(120,134,150,0.10)");
  glowBottom.addColorStop(1, "rgba(120,134,150,0)");
  ctx.fillStyle = glowBottom;
  ctx.fillRect(0, 0, WIDTH, height);

  const logo = await loadLogo();
  if (logo) {
    ctx.save();
    ctx.globalAlpha = 0.05;
    const size = 460;
    ctx.beginPath();
    ctx.arc(WIDTH - 90, height - 60, size / 2, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(logo, WIDTH - 90 - size / 2, height - 60 - size / 2, size, size);
    ctx.restore();
  }

  ctx.strokeStyle = COLORS.cardBorder;
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, WIDTH - 1, height - 1);

  ctx.font = FONTS.topbar;
  ctx.fillStyle = COLORS.topbar;
  drawTracked(ctx, "РОССИЯ · ОНЛАЙН", CONTENT_X, 17, 2.4);

  const numberLabel = `ЗАЯВКА #${number}`;
  const numberWidth = trackedWidth(FONTS.topbar, numberLabel, 2.4);
  ctx.fillStyle = "#aeb8c4";
  drawTracked(ctx, numberLabel, WIDTH - PAD_X - numberWidth, 17, 2.4);

  ctx.fillStyle = COLORS.hairline;
  ctx.fillRect(0, topbarHeight, WIDTH, 1);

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

  ctx.strokeStyle = "rgba(255,255,255,0.16)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(avatarCx, avatarCy, avatarSize / 2 - 0.5, 0, Math.PI * 2);
  ctx.stroke();

  const pillText = status.label.toUpperCase();
  const pillTextWidth = trackedWidth(FONTS.pill, pillText, 1.4);
  const pillWidth = 18 + 7 + 9 + pillTextWidth + 18;
  const pillHeight = 36;
  const pillX = WIDTH - PAD_X - pillWidth;
  const pillY = headerTop + (avatarSize - pillHeight) / 2;

  drawRoundedRect(ctx, pillX, pillY, pillWidth, pillHeight, 8);
  const pillFill = ctx.createLinearGradient(pillX, pillY, pillX, pillY + pillHeight);
  pillFill.addColorStop(0, "rgba(255,255,255,0.10)");
  pillFill.addColorStop(1, "rgba(255,255,255,0.02)");
  ctx.fillStyle = pillFill;
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.22)";
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(pillX + 18 + 3.5, pillY + pillHeight / 2, 3.5, 0, Math.PI * 2);
  ctx.fillStyle = status.accent;
  ctx.fill();

  ctx.font = FONTS.pill;
  ctx.fillStyle = "#dfe6ee";
  ctx.textBaseline = "middle";
  drawTracked(ctx, pillText, pillX + 18 + 7 + 9, pillY + pillHeight / 2 + 1, 1.4);
  ctx.textBaseline = "top";

  const textX = avatarX + avatarSize + 22;
  const textMaxWidth = pillX - textX - 26;
  const displayName = nickname.toUpperCase();

  ctx.font = FONTS.name;
  const nameLines = wrapLines(displayName, FONTS.name, textMaxWidth - 38, 1);
  const nameHeight = 36;
  drawCrown(ctx, textX, headerTop + 14, 26, "#cfd6de");

  ctx.fillStyle = chromeGradient(ctx, textX, headerTop + 10, nameHeight);
  ctx.fillText(nameLines[0], textX + 38, headerTop + 10);

  ctx.font = FONTS.tagline;
  ctx.fillStyle = "#7d8794";
  drawTracked(ctx, "СЕМЬЯ · УВАЖЕНИЕ · РАЗВИТИЕ", textX + 38, headerTop + 58, 2.6);

  rowLayout.forEach((row, index) => {
    const top = rowOffsets[index];

    drawChip(ctx, CONTENT_X, top + 16, row.key.toUpperCase(), FONTS.label, 2.2);

    ctx.font = FONTS.value;
    ctx.fillStyle = row.muted ? COLORS.valueMuted : COLORS.value;
    const valueTop = top + 16 + 30 + 12;
    row.lines.forEach((line, lineIndex) => {
      ctx.fillText(line, CONTENT_X, valueTop + lineIndex * 28);
    });

    ctx.fillStyle = COLORS.hairline;
    ctx.fillRect(CONTENT_X, top + row.height - 1, CONTENT_WIDTH, 1);
  });

  sections.forEach((section, index) => {
    const top = sectionOffsets[index];

    drawChip(ctx, CONTENT_X, top, section.title.toUpperCase(), FONTS.section, 2.2);

    const panelTop = top + 30 + 12;
    const panelHeight = section.height - 30 - 12;

    drawRoundedRect(ctx, CONTENT_X, panelTop, CONTENT_WIDTH, panelHeight, 10);
    const panelFill = ctx.createLinearGradient(CONTENT_X, panelTop, CONTENT_X + CONTENT_WIDTH, panelTop + panelHeight);
    panelFill.addColorStop(0, "rgba(255,255,255,0.045)");
    panelFill.addColorStop(1, "rgba(255,255,255,0.012)");
    ctx.fillStyle = panelFill;
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.10)";
    ctx.lineWidth = 1;
    ctx.stroke();

    const accent = ctx.createLinearGradient(CONTENT_X, panelTop, CONTENT_X, panelTop + panelHeight);
    accent.addColorStop(0, "rgba(238,243,249,0.75)");
    accent.addColorStop(1, "rgba(238,243,249,0)");
    ctx.fillStyle = accent;
    ctx.fillRect(CONTENT_X + 1, panelTop + 10, 2, panelHeight - 20);

    ctx.font = FONTS.body;
    ctx.fillStyle = COLORS.body;
    section.lines.forEach((line, lineIndex) => {
      ctx.fillText(line, CONTENT_X + 18, panelTop + 16 + lineIndex * 27);
    });
  });

  ctx.fillStyle = COLORS.divider;
  ctx.fillRect(0, footerLineY, WIDTH, 1);

  const footerTextY = footerLineY + 17;

  drawCrown(ctx, CONTENT_X, footerTextY - 2, 18, "#c9d2dc");
  ctx.font = FONTS.footerStrong;
  ctx.fillStyle = chromeGradient(ctx, CONTENT_X, footerTextY - 2, 14);
  drawTracked(ctx, familyName.toUpperCase(), CONTENT_X + 26, footerTextY, 2);

  const dateText = formatDate(application.closedAt || application.createdAt, timezone);
  const footerRight = reviewerName ? `${dateText} · @${reviewerName}` : dateText;
  const footerRightWidth = trackedWidth(FONTS.footer, footerRight, 1.6);

  ctx.font = FONTS.footer;
  ctx.fillStyle = COLORS.footer;
  drawTracked(ctx, footerRight, WIDTH - PAD_X - footerRightWidth, footerTextY, 1.6);

  return canvas.toBuffer("image/jpeg", 92);
}

module.exports = { renderApplicationCard, applicationNumber };
