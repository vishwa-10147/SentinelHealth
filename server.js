import { createServer } from "node:http";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(__dirname, "public");
const dataDir = path.join(__dirname, "data");
const dbPath = path.join(dataDir, "health-data.json");
const port = Number(process.env.PORT || 3000);

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml"
};

const seedData = {
  profile: {
    startWeight: 90,
    targetWeight: 72,
    calorieGoal: 2200
  },
  entries: [
    { date: "2026-04-06", weight: 85.1, calories: 2050, calorieGoal: 2200 },
    { date: "2026-04-13", weight: 84.3, calories: 2100, calorieGoal: 2200 },
    { date: "2026-04-20", weight: 83.9, calories: 2250, calorieGoal: 2200 },
    { date: "2026-04-27", weight: 83.2, calories: 2000, calorieGoal: 2200 },
    { date: "2026-05-04", weight: 83.2, calories: 2100, calorieGoal: 2200 },
    { date: "2026-05-05", weight: 83.0, calories: 1950, calorieGoal: 2200 },
    { date: "2026-05-06", weight: 82.8, calories: 2300, calorieGoal: 2200 },
    { date: "2026-05-07", weight: 82.6, calories: 1800, calorieGoal: 2200 },
    { date: "2026-05-08", weight: 82.5, calories: 1780, calorieGoal: 2200 },
    { date: "2026-05-09", weight: 82.4, calories: 1840, calorieGoal: 2200 },
    { date: "2026-05-10", weight: 82.4, calories: 1900, calorieGoal: 2200 }
  ]
};

async function ensureData() {
  await mkdir(dataDir, { recursive: true });
  if (!existsSync(dbPath)) {
    await writeFile(dbPath, JSON.stringify(seedData, null, 2));
  }
}

async function readDb() {
  await ensureData();
  return JSON.parse(await readFile(dbPath, "utf8"));
}

async function writeDb(db) {
  await writeFile(dbPath, JSON.stringify(db, null, 2));
}

function sendJson(res, status, payload) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

function getBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", chunk => {
      body += chunk;
      if (body.length > 1_000_000) {
        req.destroy();
        reject(new Error("Request body too large"));
      }
    });
    req.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error("Invalid JSON"));
      }
    });
  });
}

function normalizeDate(value) {
  if (!value) {
    const date = new Date();
    date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
    return date.toISOString().slice(0, 10);
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return value;
}

function cleanNumber(value) {
  if (value === "" || value === null || value === undefined) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

async function handleApi(req, res) {
  if (req.method === "GET" && req.url === "/api/health") {
    sendJson(res, 200, await readDb());
    return;
  }

  if (req.method === "POST" && req.url === "/api/entries") {
    try {
      const body = await getBody(req);
      const date = normalizeDate(body.date);
      const weight = cleanNumber(body.weight);
      const calories = cleanNumber(body.calories);
      const calorieGoal = cleanNumber(body.calorieGoal);

      if (!date) {
        sendJson(res, 400, { error: "Use a valid entry date." });
        return;
      }

      if (weight === null && calories === null) {
        sendJson(res, 400, { error: "Add weight, calories, or both." });
        return;
      }

      const db = await readDb();
      const existing = db.entries.find(entry => entry.date === date);
      const entry = {
        date,
        weight: weight ?? existing?.weight ?? null,
        calories: calories ?? existing?.calories ?? null,
        calorieGoal: calorieGoal ?? existing?.calorieGoal ?? db.profile.calorieGoal
      };

      if (existing) {
        Object.assign(existing, entry);
      } else {
        db.entries.push(entry);
      }

      db.entries.sort((a, b) => a.date.localeCompare(b.date));
      await writeDb(db);
      sendJson(res, 201, { entry, data: db });
    } catch (error) {
      sendJson(res, 400, { error: error.message });
    }
    return;
  }

  if (req.method === "PUT" && req.url === "/api/profile") {
    try {
      const body = await getBody(req);
      const startWeight = cleanNumber(body.startWeight);
      const targetWeight = cleanNumber(body.targetWeight);
      const calorieGoal = cleanNumber(body.calorieGoal);

      if ([startWeight, targetWeight, calorieGoal].some(value => value === null || value <= 0)) {
        sendJson(res, 400, { error: "Profile values must be positive numbers." });
        return;
      }

      const db = await readDb();
      db.profile = { startWeight, targetWeight, calorieGoal };
      await writeDb(db);
      sendJson(res, 200, db);
    } catch (error) {
      sendJson(res, 400, { error: error.message });
    }
    return;
  }

  sendJson(res, 404, { error: "Route not found." });
}

async function serveStatic(req, res) {
  const url = new URL(req.url, `http://localhost:${port}`);
  const requestedPath = url.pathname === "/" ? "/index.html" : decodeURIComponent(url.pathname);
  const filePath = path.normalize(path.join(publicDir, requestedPath));

  if (!filePath.startsWith(publicDir)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  try {
    const content = await readFile(filePath);
    res.writeHead(200, { "Content-Type": mimeTypes[path.extname(filePath)] || "application/octet-stream" });
    res.end(content);
  } catch {
    res.writeHead(404);
    res.end("Not found");
  }
}

createServer(async (req, res) => {
  if (req.url?.startsWith("/api/")) {
    await handleApi(req, res);
    return;
  }
  await serveStatic(req, res);
}).listen(port, () => {
  console.log(`Sentinel Health running at http://localhost:${port}`);
});
