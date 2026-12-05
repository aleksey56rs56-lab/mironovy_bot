const path = require("node:path");
const dotenv = require("dotenv");

const envPath = path.join(__dirname, "..", ".env");

dotenv.config({ path: envPath });

const PLACEHOLDER_PATTERN = /^(ВСТАВЬ|PUT[_ ]|ЗАМЕНИ|CHANGE[_ ])/i;

function isPlaceholder(value) {
  const normalized = String(value || "").trim();
  return normalized.length === 0 || PLACEHOLDER_PATTERN.test(normalized);
}

function required(name, hint) {
  const value = process.env[name];
  if (isPlaceholder(value)) {
    const error = new Error(
      `В .env не заполнено значение ${name}${hint ? ` — ${hint}` : ""}`
    );
    error.code = "ENV_PLACEHOLDER";
    throw error;
  }
  return String(value).trim();
}

function optional(name) {
  const value = process.env[name];
  return isPlaceholder(value) ? null : String(value).trim();
}

function roleIdList(name) {
  const raw = optional(name);
  if (!raw) {
    return [];
  }

  return raw
    .split(/[,\s;]+/)
    .map((value) => value.trim())
    .filter((value) => /^\d{17,20}$/.test(value));
}

const familyRoleIdsFromList = roleIdList("FAMILY_ROLE_IDS");
const familyRoleId = optional("FAMILY_ROLE_ID");
const familyRoleIds = familyRoleIdsFromList.length
  ? familyRoleIdsFromList
  : (familyRoleId ? [familyRoleId] : []);

const activityType = String(process.env.BOT_ACTIVITY_TYPE || "WATCHING").toUpperCase();
const onlineStatus = String(process.env.BOT_ONLINE_STATUS || "online").toLowerCase();

module.exports = {
  envPath,
  token: required("DISCORD_TOKEN", "токен из Discord Developer Portal"),
  clientId: required("CLIENT_ID", "Application ID из Developer Portal"),
  guildId: required("GUILD_ID", "ID сервера семьи"),
  responsibleRoleId: required("RESPONSIBLE_ROLE_ID", "роль состава, которая рассматривает заявки"),
  applicationChannelId: optional("APPLICATION_CHANNEL_ID"),
  logChannelId: optional("LOG_CHANNEL_ID"),
  ticketCategoryId: optional("TICKET_CATEGORY_ID"),
  guestRoleId: optional("GUEST_ROLE_ID"),
  familyRoleId: familyRoleId || null,
  familyRoleIds,
  activityText: process.env.BOT_ACTIVITY_TEXT || "заявки в Мироновы Famq",
  activityType: ["PLAYING", "WATCHING", "LISTENING", "COMPETING"].includes(activityType)
    ? activityType
    : "WATCHING",
  onlineStatus: ["online", "idle", "dnd", "invisible"].includes(onlineStatus)
    ? onlineStatus
    : "online",
  commandScope: String(process.env.COMMAND_SCOPE || "guild").toLowerCase(),
  timezone: String(process.env.TIMEZONE || "Asia/Yekaterinburg").trim(),
  cardMode: ["image", "embed"].includes(String(process.env.CARD_MODE || "").trim().toLowerCase())
    ? String(process.env.CARD_MODE).trim().toLowerCase()
    : "image",
  panelBannerMode: ["embed", "attachment", "off"].includes(String(process.env.PANEL_BANNER_MODE || "").trim().toLowerCase())
    ? String(process.env.PANEL_BANNER_MODE).trim().toLowerCase()
    : "off"
};
