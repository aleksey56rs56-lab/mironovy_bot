const fs = require("node:fs");
const path = require("node:path");

const logDir = path.join(__dirname, "..", "data", "logs");
const logFile = path.join(logDir, "bot.log");

function timestamp() {
  return new Date().toISOString();
}

function append(level, message, details) {
  const line = details
    ? `[${timestamp()}] [${level}] ${message} ${JSON.stringify(details)}`
    : `[${timestamp()}] [${level}] ${message}`;

  if (level === "ERROR") {
    console.error(line);
  } else {
    console.log(line);
  }

  try {
    fs.mkdirSync(logDir, { recursive: true });
    fs.appendFileSync(logFile, `${line}\n`);
  } catch {
    console.error("Не удалось записать лог в файл.");
  }
}

module.exports = {
  info: (message, details) => append("INFO", message, details),
  warn: (message, details) => append("WARN", message, details),
  error: (message, details) => append("ERROR", message, details)
};
