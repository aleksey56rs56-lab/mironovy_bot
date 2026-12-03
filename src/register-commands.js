const { REST, Routes, SlashCommandBuilder } = require("discord.js");
const config = require("./config");

const commands = [
  new SlashCommandBuilder()
    .setName("заявки-панель")
    .setDescription("Отправить панель подачи заявки в семью")
    .setDMPermission(false)
    .toJSON(),
  new SlashCommandBuilder()
    .setName("заявки-список")
    .setDescription("Показать активные заявки в семью")
    .setDMPermission(false)
    .toJSON()
];

async function main() {
  const rest = new REST({ version: "10" }).setToken(config.token);

  if (config.commandScope === "global") {
    await rest.put(Routes.applicationCommands(config.clientId), { body: commands });
    console.log("Slash-команды зарегистрированы глобально (обновление до часа).");
    return;
  }

  await rest.put(Routes.applicationGuildCommands(config.clientId, config.guildId), { body: commands });
  console.log(`Slash-команды зарегистрированы на сервере ${config.guildId}.`);
}

main().catch((error) => {
  console.error("Не удалось зарегистрировать команды:", error.message);
  process.exit(1);
});
