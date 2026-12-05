const {
  Client,
  GatewayIntentBits,
  Partials,
  Events,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  MessageFlags,
  PermissionFlagsBits,
  ChannelType,
  AttachmentBuilder
} = require("discord.js");

const path = require("node:path");
const fs = require("node:fs");

const config = require("./config");
const store = require("./storage");
const log = require("./logger");
const singleInstance = require("./single-instance");

const lock = singleInstance.acquire();
if (!lock.ok) {
  log.error(`Бот уже запущен (PID ${lock.pid}). Остановите прошлую копию и запустите заново — иначе панели и заявки будут дублироваться.`);
  process.exit(1);
}

let renderApplicationCard = null;
try {
  ({ renderApplicationCard } = require("./application-card"));
} catch (error) {
  log.warn(`Модуль карточек недоступен: ${error.message} — будет использован эмбед.`);
}

const FAMILY_NAME = "Мироновы Famq";

const PANEL_BANNER_PATH = path.join(__dirname, "..", "assets", "panel-banner.png");
const PANEL_BANNER_NAME = "panel-banner.png";

const PANEL_LOGO_PATH = path.join(__dirname, "..", "assets", "panel-logo.png");
const PANEL_LOGO_NAME = "panel-logo.png";

function hasPanelBanner() {
  return fs.existsSync(PANEL_BANNER_PATH);
}

function hasPanelLogo() {
  return fs.existsSync(PANEL_LOGO_PATH);
}

function panelLogoFiles() {
  return hasPanelLogo()
    ? [new AttachmentBuilder(PANEL_LOGO_PATH, { name: PANEL_LOGO_NAME })]
    : [];
}

function panelBannerFiles() {
  return hasPanelBanner() && config.panelBannerMode !== "off"
    ? [new AttachmentBuilder(PANEL_BANNER_PATH, { name: PANEL_BANNER_NAME })]
    : [];
}

function panelFiles() {
  const files = panelLogoFiles();

  if (config.panelBannerMode === "embed") {
    files.push(...panelBannerFiles());
  }

  return files;
}

const COLORS = {
  accent: 0xd4a62a,
  success: 0x2ecc71,
  danger: 0xe74c3c,
  muted: 0x95a5a6,
  info: 0x3498db,
  review: 0x5865f2
};

const PANEL_COLOR = 0x000000;
const WELCOME_COLOR = 0x5865f2;

const STATUS_LABELS = {
  open: "ожидает рассмотрения",
  in_review: "на рассмотрении",
  accepted: "принята",
  rejected: "отклонена",
  closed: "закрыта"
};

const DECISION_LABELS = {
  accepted: "Принята",
  rejected: "Отклонена",
  closed: "Закрыта"
};

const STATUS_EMOJI = {
  open: "📩",
  in_review: "🔍",
  accepted: "✅",
  rejected: "❌",
  closed: "🔒"
};

const STATUS_BADGE = {
  open: "🟡 Ожидает рассмотрения",
  in_review: "🔵 На рассмотрении",
  accepted: "🟢 Принята",
  rejected: "🔴 Отклонена",
  closed: "⚪ Закрыта"
};

const EMBED_DIVIDER = "▬".repeat(28);

function applicationNumber(application) {
  return String(application.number || application.id || 0).padStart(3, "0");
}

function formatDate(value) {
  if (!value) {
    return null;
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return new Intl.DateTimeFormat("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: config.timezone || "Asia/Yekaterinburg"
  }).format(date);
}

function clip(text, max = 1000) {
  const value = String(text || "").trim();
  if (!value) {
    return "—";
  }

  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

function quotedAnswer(text) {
  return clip(text)
    .split("\n")
    .map((line) => `> ${line}`)
    .join("\n");
}

const ids = {
  panelOpen: "mrf_application_open",
  modalSubmit: "mrf_application_submit",
  take: "mrf_application_take:",
  accept: "mrf_application_accept:",
  reject: "mrf_application_reject:",
  close: "mrf_application_close:"
};

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers],
  partials: [Partials.GuildMember]
});

function isResponsible(member) {
  if (!member) {
    return false;
  }

  if (member.permissions?.has(PermissionFlagsBits.Administrator)) {
    return true;
  }

  return Boolean(config.responsibleRoleId && member.roles?.cache?.has(config.responsibleRoleId));
}

function isSnowflake(value) {
  return /^\d{17,20}$/.test(String(value || "").trim());
}

async function getReviewChannel(guild) {
  const channelId = config.applicationChannelId || config.logChannelId;
  if (!channelId) {
    return null;
  }

  const channel = guild
    ? await guild.channels.fetch(channelId).catch(() => null)
    : null;

  const resolved = channel || await client.channels.fetch(channelId).catch(() => null);
  return resolved?.isTextBased() ? resolved : null;
}

const PANEL_DESCRIPTION = [
  '## Заявка на вступление в семью "Мироновы"',
  "",
  "**Добро пожаловать! Перед вступлением ознакомься с критериями отбора.**",
  "",
  "### 📌 Требования к кандидату:",
  "• 🧑‍💼 **18+ лет (IRL)** — только совершеннолетние, без исключений;",
  "• 🧠 **Адекватность** — без токсичности, конфликтов и лишней драмы;",
  "• 🤝 **Желание помогать семье** — играть вместе с коллективом;",
  "• 🎙️ **Наличие микрофона** — и готовность общаться в голосовых;",
  "• 📘 **Соблюдение правил** — сервера и проекта, для всех одинаково;",
  "• 🪪 **Смена фамилии на Миронов(а)** — после принятия обязательна;",
  "• 📦 **Семейные контракты** — участие в активностях семьи;",
  "",
  "### 🚫 Что запрещено:",
  "❌ **Сомнительные Discord-серверы**, связанные с другими семьями;",
  "❌ **Действия, вредящие семье** или её репутации;",
  "",
  "**Если согласен с требованиями — нажми кнопку ниже.**"
].join("\n");

function panelEmbed() {
  const embed = new EmbedBuilder()
    .setColor(PANEL_COLOR)
    .setDescription(PANEL_DESCRIPTION)
    .setFooter({ text: `${FAMILY_NAME} • набор в семью открыт` })
    .setTimestamp();

  if (hasPanelLogo()) {
    embed.setAuthor({ name: FAMILY_NAME, iconURL: `attachment://${PANEL_LOGO_NAME}` });
  }

  if (hasPanelBanner() && config.panelBannerMode === "embed") {
    embed.setImage(`attachment://${PANEL_BANNER_NAME}`);
  }

  return embed;
}

function welcomeEmbed(member) {
  const lines = [
    "**Добро пожаловать в семью**",
    `Рады видеть тебя, <@${member.id}>!`,
    "",
    "**Ник на сервере**",
    "Поставь ник по форме:",
    "`Ник в игре | Статик`",
    "Пример: `Алексей Миронов | 128391`"
  ];

  return new EmbedBuilder()
    .setColor(WELCOME_COLOR)
    .setDescription(lines.join("\n"))
    .setTimestamp();
}

function panelButtons() {
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(ids.panelOpen)
        .setLabel("Подать заявку")
        .setEmoji("📩")
        .setStyle(ButtonStyle.Primary)
    )
  ];
}

function applicationModal() {
  const modal = new ModalBuilder()
    .setCustomId(ids.modalSubmit)
    .setTitle(`Заявка в ${FAMILY_NAME}`);

  const nickname = new TextInputBuilder()
    .setCustomId("nickname")
    .setLabel("Ник / имя")
    .setStyle(TextInputStyle.Short)
    .setMinLength(2)
    .setMaxLength(40)
    .setRequired(true);

  const age = new TextInputBuilder()
    .setCustomId("age")
    .setLabel("Возраст")
    .setStyle(TextInputStyle.Short)
    .setMinLength(1)
    .setMaxLength(20)
    .setRequired(true);

  const online = new TextInputBuilder()
    .setCustomId("online")
    .setLabel("Сколько времени готов уделять?")
    .setStyle(TextInputStyle.Short)
    .setMinLength(2)
    .setMaxLength(80)
    .setRequired(true);

  const experience = new TextInputBuilder()
    .setCustomId("experience")
    .setLabel("Опыт / прошлые семьи")
    .setStyle(TextInputStyle.Paragraph)
    .setMinLength(5)
    .setMaxLength(500)
    .setRequired(true);

  const reason = new TextInputBuilder()
    .setCustomId("reason")
    .setLabel("Почему хочешь к нам?")
    .setStyle(TextInputStyle.Paragraph)
    .setMinLength(10)
    .setMaxLength(700)
    .setRequired(true);

  return modal.addComponents(
    new ActionRowBuilder().addComponents(nickname),
    new ActionRowBuilder().addComponents(age),
    new ActionRowBuilder().addComponents(online),
    new ActionRowBuilder().addComponents(experience),
    new ActionRowBuilder().addComponents(reason)
  );
}

function applicationEmbed(application, user = null) {
  const answers = application.answers || {};
  const number = applicationNumber(application);
  const statusBadge = STATUS_BADGE[application.status] || "📩 Заявка";
  const decisionText = DECISION_LABELS[application.status] || null;
  const candidate = user ? `${user}` : (isSnowflake(application.userId) ? `<@${application.userId}>` : "Кандидат");
  const statusEmoji = STATUS_EMOJI[application.status] || "📩";
  const decidedAt = formatDate(application.closedAt);
  const createdAt = formatDate(application.createdAt);

  const statusColor = application.status === "accepted"
    ? COLORS.success
    : application.status === "rejected"
      ? COLORS.danger
      : application.status === "in_review"
        ? COLORS.review
        : application.status === "closed"
          ? COLORS.muted
          : COLORS.accent;

  const footerParts = [FAMILY_NAME, `заявка #${number}`];
  if (decidedAt) {
    footerParts.push(decidedAt);
  } else if (createdAt) {
    footerParts.push(createdAt);
  }

  const embed = new EmbedBuilder()
    .setColor(statusColor)
    .setTitle(`${statusEmoji} Заявка #${number}`)
    .setDescription([
      `${candidate} — кандидат на вступление в семью.`,
      "",
      `**Статус:** ${statusBadge}`,
      EMBED_DIVIDER
    ].join("\n"))
    .addFields(
      { name: "🧑 Ник / имя", value: quotedAnswer(answers.nickname), inline: true },
      { name: "🎂 Возраст", value: quotedAnswer(answers.age), inline: true },
      { name: "🕒 Онлайн", value: quotedAnswer(answers.online), inline: true },
      { name: "📜 Опыт / прошлые семьи", value: quotedAnswer(answers.experience) },
      { name: "💬 Почему к нам", value: quotedAnswer(answers.reason) }
    )
    .setFooter({ text: footerParts.join(" • ") })
    .setTimestamp(new Date(application.closedAt || application.createdAt || Date.now()));

  if (user && typeof user.displayAvatarURL === "function") {
    const avatar = user.displayAvatarURL({ size: 128 });
    embed.setAuthor({ name: `${user.username} • ${user.id}`, iconURL: avatar });
    embed.setThumbnail(avatar);
  }

  if (application.reviewerId) {
    embed.addFields({ name: "👀 Рассматривает", value: `<@${application.reviewerId}>`, inline: true });
  }

  if (application.handledBy) {
    if (decisionText) {
      embed.addFields({
        name: "📌 Решение",
        value: decidedAt ? `${decisionText}\n${decidedAt}` : decisionText,
        inline: true
      });
    }
    embed.addFields({ name: "🛡 Решение принял", value: `<@${application.handledBy}>`, inline: true });
  }

  return embed;
}

function reviewButtons(application) {
  const closed = !store.ACTIVE_STATUSES.includes(application.status);

  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`${ids.take}${application.id}`)
        .setLabel(application.reviewerId ? "На рассмотрении" : "Взять в работу")
        .setEmoji("✋")
        .setStyle(ButtonStyle.Primary)
        .setDisabled(closed || Boolean(application.reviewerId)),
      new ButtonBuilder()
        .setCustomId(`${ids.accept}${application.id}`)
        .setLabel("Принять")
        .setEmoji("✅")
        .setStyle(ButtonStyle.Success)
        .setDisabled(closed),
      new ButtonBuilder()
        .setCustomId(`${ids.reject}${application.id}`)
        .setLabel("Отклонить")
        .setEmoji("❌")
        .setStyle(ButtonStyle.Danger)
        .setDisabled(closed),
      new ButtonBuilder()
        .setCustomId(`${ids.close}${application.id}`)
        .setLabel("Закрыть")
        .setEmoji("🔒")
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(closed)
    )
  ];
}

function candidateEmbed(type, application, reviewer = null) {
  const number = applicationNumber(application);
  const dateText = formatDate(application.closedAt || application.createdAt);
  const footer = [FAMILY_NAME, `заявка #${number}`, dateText].filter(Boolean).join(" • ");

  const embed = new EmbedBuilder()
    .setFooter({ text: footer })
    .setTimestamp();

  if (type === "submitted") {
    return embed
      .setColor(COLORS.info)
      .setTitle("📩 Заявка отправлена")
      .setDescription([
        "Здравствуйте! Ваша заявка находится на рассмотрении состава семьи.",
        "",
        EMBED_DIVIDER,
        "**Что дальше:**",
        "• состав семьи изучит анкету и свяжется с вами;",
        "• если понадобятся уточнения — вам напишут в личные сообщения;",
        "• обычно ответ приходит в течение суток.",
        "",
        "_Спасибо за интерес к семье_"
      ].join("\n"));
  }

  if (type === "review") {
    const reviewerMention = reviewer?.id ? `<@${reviewer.id}>` : "ответственный";
    return embed
      .setColor(COLORS.review)
      .setTitle("🔍 Заявка взята в работу")
      .setDescription([
        "Здравствуйте! Ваша заявка находится на рассмотрении.",
        "",
        `**Рассматривает:** ${reviewerMention}`,
        EMBED_DIVIDER,
        "Если есть вопросы — можете задать их здесь, в ответ на это сообщение.",
        "Пожалуйста, ожидайте ответа. Спасибо за терпение."
      ].join("\n"));
  }

  if (type === "accepted") {
    return embed
      .setColor(COLORS.success)
      .setTitle("🎉 Добро пожаловать в семью")
      .setDescription([
        "Здравствуйте! Мы рассмотрели вашу заявку и приняли вас в семью «Мироновы».",
        "",
        EMBED_DIVIDER,
        "**Что сделать сейчас:**",
        "• сменить ник по форме `Ник в игре | Статик`;",
        "• пример: `Алексей Миронов | 128391`;",
        "• заглянуть в чат семьи и поздороваться.",
        "",
        "_Если что-то непонятно — напишите составу, поможем._"
      ].join("\n"));
  }

  if (type === "rejected") {
    return embed
      .setColor(COLORS.danger)
      .setTitle("📭 Заявка отклонена")
      .setDescription([
        "Здравствуйте! Мы рассмотрели вашу заявку, но сейчас не готовы её одобрить.",
        "",
        EMBED_DIVIDER,
        "Это не оценка вас как человека — просто сейчас семья не может принять ещё одного участника.",
        "Вы можете подать заявку позже, когда у семьи появится место.",
        "",
        "_Спасибо за уделённое время и интерес._"
      ].join("\n"));
  }

  return embed
    .setColor(COLORS.muted)
    .setTitle("🔒 Заявка закрыта")
    .setDescription([
      "Здравствуйте! Ваша заявка закрыта.",
      "",
      "Если это произошло по ошибке — напишите составу семьи.",
      "",
      "_Спасибо за интерес._"
    ].join("\n"));
}

async function sendCandidateMessage(userId, embed) {
  if (!isSnowflake(userId)) {
    return null;
  }

  const user = await client.users.fetch(userId, { force: true }).catch(() => null);
  if (!user) {
    return false;
  }

  return user.send({ embeds: [embed] })
    .then(() => true)
    .catch((error) => {
      log.warn(`Не удалось отправить ЛС ${userId}: ${error.message}`);
      return false;
    });
}

const nameCache = new Map();

async function resolveDisplayName(userId) {
  if (!isSnowflake(userId)) {
    return null;
  }

  if (nameCache.has(userId)) {
    return nameCache.get(userId);
  }

  const user = await client.users.fetch(userId).catch(() => null);
  const name = user ? (user.globalName || user.username) : null;

  if (name) {
    nameCache.set(userId, name);
  }

  return name;
}

async function applicationPayload(application, user = null) {
  let candidate = user;

  if (!candidate && isSnowflake(application.userId)) {
    candidate = await client.users.fetch(application.userId).catch(() => null);
  }

  if (config.cardMode !== "embed" && renderApplicationCard) {
    try {
      const buffer = await renderApplicationCard({
        application,
        user: candidate,
        familyName: FAMILY_NAME,
        timezone: config.timezone,
        reviewerName: await resolveDisplayName(application.handledBy || application.reviewerId)
      });

      return {
        files: [new AttachmentBuilder(buffer, { name: `zayavka-${applicationNumber(application)}.png` })],
        embeds: []
      };
    } catch (error) {
      log.warn(`Не удалось отрисовать карточку заявки: ${error.message}`);
    }
  }

  return { embeds: [applicationEmbed(application, candidate)] };
}

async function refreshApplicationMessage(application) {
  if (!application.channelId || !application.messageId) {
    return;
  }

  const channel = await client.channels.fetch(application.channelId).catch(() => null);
  if (!channel?.isTextBased()) {
    return;
  }

  const message = await channel.messages.fetch(application.messageId).catch(() => null);
  if (!message) {
    return;
  }

  const payload = await applicationPayload(application);

  await message.edit({
    ...payload,
    components: reviewButtons(application)
  }).catch(() => null);
}

function ticketName(application) {
  const raw = String(application.answers?.nickname || "кандидат")
    .toLowerCase()
    .replace(/[^a-zа-яё0-9]+/gi, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 20) || "кандидат";

  return `заявка-${application.number || application.id}-${raw}`.slice(0, 95);
}

function ticketGreetingEmbed(application, user = null) {
  const number = applicationNumber(application);
  const avatar = user && typeof user.displayAvatarURL === "function"
    ? user.displayAvatarURL({ size: 128 })
    : null;

  const embed = new EmbedBuilder()
    .setColor(COLORS.info)
    .setTitle("👋 Здравствуйте!")
    .setDescription([
      `Ваша заявка **#${number}** находится на рассмотрении состава семьи.`,
      "",
      EMBED_DIVIDER,
      "**В этом канале можно:**",
      "• задать вопросы по заявке;",
      "• уточнить детали анкеты;",
      "• договориться о голосовом собеседовании.",
      "",
      "Состав семьи подключится к диалогу в ближайшее время. Пожалуйста, не удаляйте сообщения — по ним принимается решение."
    ].join("\n"))
    .setFooter({ text: `${FAMILY_NAME} • личный канал по заявке` })
    .setTimestamp();

  if (avatar) {
    embed.setAuthor({ name: user.username, iconURL: avatar });
  }

  return embed;
}

async function createTicketChannel(guild, application, user) {
  if (!config.ticketCategoryId) {
    return null;
  }

  const category = guild.channels.cache.get(config.ticketCategoryId);
  if (!category) {
    log.warn(`Категория тикетов ${config.ticketCategoryId} не найдена — тикет не создан.`);
    return null;
  }

  const overwrites = [
    {
      id: guild.id,
      deny: [PermissionFlagsBits.ViewChannel]
    },
    {
      id: client.user.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.ManageChannels,
        PermissionFlagsBits.EmbedLinks,
        PermissionFlagsBits.AttachFiles
      ]
    },
    {
      id: application.userId,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.AttachFiles
      ]
    }
  ];

  if (config.responsibleRoleId) {
    overwrites.push({
      id: config.responsibleRoleId,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.EmbedLinks,
        PermissionFlagsBits.AttachFiles
      ]
    });
  }

  const channel = await guild.channels.create({
    name: ticketName(application),
    type: ChannelType.GuildText,
    parent: config.ticketCategoryId,
    topic: `Заявка #${application.number || application.id} • ${user.tag}`,
    permissionOverwrites: overwrites
  }).catch((error) => {
    log.error(`Не удалось создать тикет: ${error.message}`);
    return null;
  });

  if (!channel) {
    return null;
  }

  await channel.send({
    content: `${user} — это ваш личный канал по заявке.`,
    embeds: [ticketGreetingEmbed(application, user)]
  }).catch((error) => log.warn(`Не удалось отправить приветствие в тикет: ${error.message}`));

  await channel.send({
    ...await applicationPayload(application, user),
    components: reviewButtons(application)
  }).catch((error) => log.warn(`Не удалось отправить анкету в тикет: ${error.message}`));

  return channel;
}

async function deleteTicketChannel(guild, application, reason) {
  if (!application.ticketChannelId) {
    return;
  }

  const channel = await guild.channels.fetch(application.ticketChannelId).catch(() => null);
  if (!channel) {
    return;
  }

  await channel.delete(`Заявка #${application.number || application.id}: ${reason}`)
    .catch((error) => log.warn(`Не удалось удалить тикет: ${error.message}`));
}

async function handleApplicationSubmit(interaction) {
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  const existing = store.findActiveApplicationByUser(interaction.user.id);
  if (existing) {
    await interaction.editReply("У вас уже есть открытая заявка. Дождитесь решения состава семьи.");
    return;
  }

  const reviewChannel = await getReviewChannel(interaction.guild);
  if (!reviewChannel) {
    await interaction.editReply("Не найден канал для заявок. Проверьте `APPLICATION_CHANNEL_ID` в `.env` и права бота на этот канал.");
    return;
  }

  const answers = {
    nickname: interaction.fields.getTextInputValue("nickname").trim(),
    age: interaction.fields.getTextInputValue("age").trim(),
    online: interaction.fields.getTextInputValue("online").trim(),
    experience: interaction.fields.getTextInputValue("experience").trim(),
    reason: interaction.fields.getTextInputValue("reason").trim()
  };

  const application = store.createApplication(interaction.user.id, answers);

  const message = await reviewChannel.send({
    content: `<@&${config.responsibleRoleId}> ${interaction.user}`,
    ...await applicationPayload(application, interaction.user),
    components: reviewButtons(application),
    allowedMentions: { roles: [config.responsibleRoleId], users: [interaction.user.id] }
  }).catch((error) => {
    log.error(`Не удалось отправить заявку в канал: ${error.message}`);
    return null;
  });

  if (!message) {
    await interaction.editReply("Не удалось отправить заявку в канал рассмотрения. Напишите администрации.");
    return;
  }

  store.updateApplication(application.id, { messageId: message.id, channelId: reviewChannel.id });
  log.info(`Новая заявка #${application.number} от ${interaction.user.tag}`);

  const ticket = await createTicketChannel(interaction.guild, store.getApplication(application.id), interaction.user);
  if (ticket) {
    store.updateApplication(application.id, { ticketChannelId: ticket.id });
    log.info(`Тикет заявки #${application.number}: ${ticket.name} (${ticket.id})`);
  }

  const dmSent = await sendCandidateMessage(interaction.user.id, candidateEmbed("submitted", application));
  await interaction.editReply(dmSent
    ? "Заявка отправлена составу семьи. Ожидайте решения."
    : "Заявка отправлена составу семьи. Не удалось написать вам в ЛС — проверьте настройки приватности Discord.");
}

async function handleTake(interaction) {
  if (!isResponsible(interaction.member)) {
    await interaction.reply({ content: "Эта кнопка доступна только составу семьи.", flags: MessageFlags.Ephemeral });
    return;
  }

  const applicationId = interaction.customId.slice(ids.take.length);
  const application = store.getApplication(applicationId);

  if (!application || !store.ACTIVE_STATUSES.includes(application.status)) {
    await interaction.reply({ content: "Заявка не найдена или уже закрыта.", flags: MessageFlags.Ephemeral });
    return;
  }

  if (application.reviewerId) {
    await interaction.reply({ content: `Заявку уже рассматривает <@${application.reviewerId}>.`, flags: MessageFlags.Ephemeral });
    return;
  }

  const updated = store.updateApplication(application.id, {
    status: "in_review",
    reviewerId: interaction.user.id,
    reviewedAt: new Date().toISOString()
  });

  await interaction.update({
    ...await applicationPayload(updated),
    components: reviewButtons(updated)
  });

  await refreshApplicationMessage(updated);

  const dmSent = await sendCandidateMessage(application.userId, candidateEmbed("review", updated, interaction.user));
  if (dmSent === false) {
    await interaction.followUp({
      content: `<@${application.userId}> не получил сообщение в ЛС — скорее всего, закрыты личные сообщения от участников сервера.`,
      flags: MessageFlags.Ephemeral
    }).catch(() => null);
  }
}

async function handleDecision(interaction, status) {
  if (!isResponsible(interaction.member)) {
    await interaction.reply({ content: "Эта кнопка доступна только составу семьи.", flags: MessageFlags.Ephemeral });
    return;
  }

  const prefixes = {
    accepted: ids.accept,
    rejected: ids.reject,
    closed: ids.close
  };
  const applicationId = interaction.customId.slice(prefixes[status].length);
  const application = store.getApplication(applicationId);

  if (!application || !store.ACTIVE_STATUSES.includes(application.status)) {
    await interaction.reply({ content: "Заявка не найдена или уже закрыта.", flags: MessageFlags.Ephemeral });
    return;
  }

  const updated = store.updateApplication(application.id, {
    status,
    handledBy: interaction.user.id,
    closedAt: new Date().toISOString()
  });

  log.info(`Заявка #${updated.number} — ${status}, решение: ${interaction.user.tag}`);

  let roleNote = "";
  const rolesToAdd = config.familyRoleIds || [];
  if (status === "accepted" && rolesToAdd.length && isSnowflake(application.userId)) {
    const member = await interaction.guild.members.fetch(application.userId).catch(() => null);
    if (!member) {
      roleNote = " Участник не найден на сервере — роли не выданы.";
    } else {
      const failedRoles = [];

      for (const roleId of rolesToAdd) {
        const roleAdded = await member.roles.add(roleId).catch((error) => {
          log.warn(`Не удалось выдать роль ${roleId}: ${error.message}`);
          return null;
        });

        if (!roleAdded) {
          failedRoles.push(roleId);
        } else {
          log.info(`Роль ${roleId} выдана ${member.user.tag}`);
        }
      }

      if (failedRoles.length) {
        roleNote = ` Не удалось выдать роли: ${failedRoles.map((roleId) => `<@&${roleId}>`).join(", ")} — проверьте права бота и позицию ролей.`;
      }

      if (!config.guestRoleId) {
        log.warn("GUEST_ROLE_ID не задан в окружении — роль гостя не снимается.");
      } else if (!member.roles.cache.has(config.guestRoleId)) {
        log.info(`У ${member.user.tag} нет роли гостя — снимать нечего.`);
      } else {
        const removed = await member.roles.remove(config.guestRoleId).catch((error) => {
          log.warn(`Не удалось снять роль гостя: ${error.message}`);
          return null;
        });
        if (!removed) {
          roleNote += " Не удалось снять роль гостя — проверьте права бота и позицию роли.";
        } else {
          log.info(`Роль гостя снята с ${member.user.tag}`);
        }
      }
    }
  }

  await interaction.update({
    ...await applicationPayload(updated),
    components: reviewButtons(updated)
  });

  await refreshApplicationMessage(updated);
  await deleteTicketChannel(interaction.guild, updated, DECISION_LABELS[status] || status);

  const dmSent = await sendCandidateMessage(application.userId, candidateEmbed(status, updated, interaction.user));
  if (dmSent === false) {
    await interaction.followUp({
      content: `<@${application.userId}> не получил сообщение в ЛС — скорее всего, закрыты личные сообщения от участников сервера.${roleNote}`,
      flags: MessageFlags.Ephemeral
    }).catch(() => null);
  } else if (roleNote) {
    await interaction.followUp({ content: roleNote.trim(), flags: MessageFlags.Ephemeral }).catch(() => null);
  }
}

async function handlePanelCommand(interaction) {
  if (!isResponsible(interaction.member)) {
    await interaction.reply({ content: "Отправлять панель заявок может только состав семьи.", flags: MessageFlags.Ephemeral });
    return;
  }

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  log.info(`Панель: interaction=${interaction.id} канал=${interaction.channelId}`);

  const sent = await interaction.channel.send({
    embeds: [panelEmbed()],
    components: panelButtons(),
    files: panelFiles()
  });

  if (config.panelBannerMode === "attachment") {
    const bannerFiles = panelBannerFiles();
    if (bannerFiles.length) {
      await interaction.channel.send({ files: bannerFiles });
    }
  }

  log.info(`Панель отправлена: message=${sent.id}`);
  await interaction.editReply({ content: "Панель заявок отправлена." });
}

async function handleListCommand(interaction) {
  if (!isResponsible(interaction.member)) {
    await interaction.reply({ content: "Список заявок доступен только составу семьи.", flags: MessageFlags.Ephemeral });
    return;
  }

  const active = store.listActiveApplications();
  if (active.length === 0) {
    await interaction.reply({ content: "Активных заявок сейчас нет.", flags: MessageFlags.Ephemeral });
    return;
  }

  const shown = active.slice(0, 20);
  const lines = shown.map((application) => {
    const reviewer = application.reviewerId ? ` • рассматривает <@${application.reviewerId}>` : "";
    return `**#${application.number}** — <@${application.userId}> (${STATUS_LABELS[application.status] || application.status})${reviewer}`;
  });

  const embed = new EmbedBuilder()
    .setColor(COLORS.accent)
    .setTitle("Активные заявки")
    .setDescription(lines.join("\n"))
    .setFooter({ text: `Всего активных: ${active.length}` })
    .setTimestamp();

  await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
}

client.once(Events.ClientReady, async (readyClient) => {
  log.info(`Бот запущен как ${readyClient.user.tag}`);
  readyClient.user.setPresence({
    status: config.onlineStatus,
    activities: [{ name: config.activityText, type: config.activityType }]
  });

  const guild = readyClient.guilds.cache.get(config.guildId);
  if (!guild) {
    log.error(`Бот не на сервере ${config.guildId}. Пригласите его на сервер.`);
    return;
  }

  log.info(`Сервер: ${guild.name} (${guild.id})`);
  log.info(`Роли: при принятии=${(config.familyRoleIds || []).join(", ") || "нет"}, снимается=${config.guestRoleId || "нет"}, категория тикетов=${config.ticketCategoryId || "нет"}`);

  if (!config.applicationChannelId && !config.logChannelId) {
    log.warn("Не задан APPLICATION_CHANNEL_ID — заявки некуда отправлять.");
  }
});

client.on(Events.GuildMemberAdd, async (member) => {
  if (member.user.bot) {
    return;
  }

  try {
    await member.send({ embeds: [welcomeEmbed(member)] });
    log.info(`Приветствие в ЛС отправлено: ${member.user.tag} (${member.id})`);
  } catch (error) {
    log.warn(`Приветствие в ЛС не ушло ${member.user.tag}: ${error.message}`);
  }
});

client.on(Events.InteractionCreate, async (interaction) => {
  try {
    if (interaction.isChatInputCommand()) {
      if (interaction.commandName === "заявки-панель") {
        await handlePanelCommand(interaction);
        return;
      }

      if (interaction.commandName === "заявки-список") {
        await handleListCommand(interaction);
        return;
      }

      return;
    }

    if (interaction.isButton()) {
      if (interaction.customId === ids.panelOpen) {
        await interaction.showModal(applicationModal());
        return;
      }

      if (interaction.customId.startsWith(ids.take)) {
        await handleTake(interaction);
        return;
      }

      if (interaction.customId.startsWith(ids.accept)) {
        await handleDecision(interaction, "accepted");
        return;
      }

      if (interaction.customId.startsWith(ids.reject)) {
        await handleDecision(interaction, "rejected");
        return;
      }

      if (interaction.customId.startsWith(ids.close)) {
        await handleDecision(interaction, "closed");
      }

      return;
    }

    if (interaction.isModalSubmit() && interaction.customId === ids.modalSubmit) {
      await handleApplicationSubmit(interaction);
    }
  } catch (error) {
    log.error(`Ошибка обработки взаимодействия: ${error.message}`);

    const payload = { content: "Произошла ошибка. Попробуйте ещё раз или напишите администрации.", flags: MessageFlags.Ephemeral };
    if (interaction.isRepliable()) {
      if (interaction.deferred || interaction.replied) {
        await interaction.followUp(payload).catch(() => null);
      } else {
        await interaction.reply(payload).catch(() => null);
      }
    }
  }
});

client.on(Events.Error, (error) => log.error(`Ошибка клиента: ${error.message}`));
client.on(Events.Warn, (message) => log.warn(message));

process.on("unhandledRejection", (error) => {
  log.error(`Необработанный reject: ${error?.message || error}`);
});

process.on("uncaughtException", (error) => {
  log.error(`Необработанное исключение: ${error?.stack || error}`);
});

client.login(config.token).catch((error) => {
  log.error(`Не удалось войти: ${error.message}`);
  process.exit(1);
});
