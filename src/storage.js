const fs = require("node:fs");
const path = require("node:path");

const dataDir = path.join(__dirname, "..", "data");
const dbFile = path.join(dataDir, "db.json");
const tmpFile = path.join(dataDir, "db.json.tmp");

const ACTIVE_STATUSES = ["open", "in_review"];

function emptyData() {
  return {
    nextApplicationNumber: 1,
    applications: {}
  };
}

function ensureStorage() {
  fs.mkdirSync(dataDir, { recursive: true });
  if (!fs.existsSync(dbFile)) {
    writeData(emptyData());
  }
}

function readData() {
  ensureStorage();

  try {
    const raw = fs.readFileSync(dbFile, "utf8").trim();
    if (!raw) {
      return emptyData();
    }

    const parsed = JSON.parse(raw);
    return {
      nextApplicationNumber: Number(parsed.nextApplicationNumber) || 1,
      applications: parsed.applications && typeof parsed.applications === "object"
        ? parsed.applications
        : {}
    };
  } catch (error) {
    const broken = `${dbFile}.broken-${Date.now()}`;
    try {
      fs.copyFileSync(dbFile, broken);
    } catch {
      // ignore
    }
    console.error(`База повреждена, создан бэкап: ${broken}`, error.message);
    writeData(emptyData());
    return emptyData();
  }
}

function writeData(data) {
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(tmpFile, dbFile);
}

function createApplication(userId, answers, source = "discord") {
  const data = readData();
  const id = String(data.nextApplicationNumber);
  data.nextApplicationNumber = data.nextApplicationNumber + 1;

  data.applications[id] = {
    id,
    number: Number(id),
    userId: String(userId),
    answers,
    source,
    status: "open",
    createdAt: new Date().toISOString()
  };

  writeData(data);
  return data.applications[id];
}

function getApplication(applicationId) {
  const application = readData().applications[String(applicationId)];
  return application || null;
}

function findActiveApplicationByUser(userId) {
  return listApplications().find((application) => {
    return application.userId === String(userId) && ACTIVE_STATUSES.includes(application.status);
  }) || null;
}

function updateApplication(applicationId, patch) {
  const data = readData();
  const key = String(applicationId);
  const current = data.applications[key];

  if (!current) {
    return null;
  }

  data.applications[key] = {
    ...current,
    ...patch,
    updatedAt: new Date().toISOString()
  };

  writeData(data);
  return data.applications[key];
}

function listApplications() {
  return Object.values(readData().applications);
}

function listActiveApplications() {
  return listApplications()
    .filter((application) => ACTIVE_STATUSES.includes(application.status))
    .sort((a, b) => (a.number || 0) - (b.number || 0));
}

function listUserApplications(userId) {
  return listApplications()
    .filter((application) => application.userId === String(userId))
    .sort((a, b) => (b.number || 0) - (a.number || 0));
}

function countApplicationsByStatus() {
  const counters = { open: 0, in_review: 0, accepted: 0, rejected: 0, closed: 0 };

  for (const application of listApplications()) {
    if (Object.hasOwn(counters, application.status)) {
      counters[application.status] += 1;
    }
  }

  counters.total = Object.values(counters).reduce((sum, value) => sum + value, 0);
  return counters;
}

module.exports = {
  ACTIVE_STATUSES,
  dbFile,
  createApplication,
  getApplication,
  findActiveApplicationByUser,
  updateApplication,
  listApplications,
  listActiveApplications,
  listUserApplications,
  countApplicationsByStatus
};
