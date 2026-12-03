const fs = require("node:fs");
const path = require("node:path");

const LOCK_PATH = path.join(__dirname, "..", "data", "bot.lock");

function readPid() {
  try {
    const raw = fs.readFileSync(LOCK_PATH, "utf8").trim();
    const pid = Number.parseInt(raw, 10);
    return Number.isInteger(pid) && pid > 0 ? pid : null;
  } catch {
    return null;
  }
}

function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === "EPERM";
  }
}

function acquire() {
  fs.mkdirSync(path.dirname(LOCK_PATH), { recursive: true });

  const existing = readPid();
  if (existing && existing !== process.pid && isAlive(existing)) {
    return { ok: false, pid: existing };
  }

  fs.writeFileSync(LOCK_PATH, String(process.pid), "utf8");

  const release = () => {
    try {
      if (readPid() === process.pid) {
        fs.unlinkSync(LOCK_PATH);
      }
    } catch {
      /* уже удалён */
    }
  };

  process.on("exit", release);
  process.on("SIGINT", () => process.exit(0));
  process.on("SIGTERM", () => process.exit(0));

  return { ok: true };
}

module.exports = { acquire, LOCK_PATH };
