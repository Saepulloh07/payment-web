import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createSeedData } from "./seed.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(__dirname, "data");
const storePath = path.join(dataDir, "store.json");

let cache = null;

function ensureStore() {
  fs.mkdirSync(dataDir, { recursive: true });
  if (!fs.existsSync(storePath)) {
    const seed = createSeedData();
    fs.writeFileSync(storePath, JSON.stringify(seed, null, 2), "utf8");
    console.log("[sagara] Data demo dibuat di server/data/store.json");
  }
}

export function getDb() {
  if (cache) return cache;
  ensureStore();
  try {
    cache = JSON.parse(fs.readFileSync(storePath, "utf8"));
  } catch (error) {
    console.error("[sagara] Gagal membaca store, membuat ulang data demo.", error);
    cache = createSeedData();
    fs.writeFileSync(storePath, JSON.stringify(cache, null, 2), "utf8");
  }
  return cache;
}

export function saveDb(db = cache) {
  if (!db) return;
  cache = db;
  ensureStore();
  const tmp = `${storePath}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), "utf8");
  fs.renameSync(tmp, storePath);
}

export function resetDb() {
  cache = createSeedData();
  saveDb(cache);
  return cache;
}

export function getUserById(id) {
  return getDb().users.find((user) => user.id === id) || null;
}

export function getAccount(userId) {
  return getDb().accounts.find((account) => account.userId === userId) || null;
}

export function getTransactionsFor(userId) {
  return getDb().transactions.filter((tx) => tx.userId === userId);
}

export function addNotification(userId, payload) {
  const db = getDb();
  const notification = {
    id: `ntf_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    userId,
    read: false,
    createdAt: new Date().toISOString(),
    type: "info",
    href: "/app",
    ...payload,
  };
  db.notifications.unshift(notification);
  return notification;
}

export function addTransaction(userId, payload) {
  const db = getDb();
  const tx = {
    id: `trx_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    userId,
    status: "berhasil",
    method: "Saldo Sagara",
    category: "lainnya",
    direction: "out",
    reference: `SGR-${Math.floor(100000 + Math.random() * 899999)}`,
    createdAt: new Date().toISOString(),
    ...payload,
  };
  db.transactions.unshift(tx);
  return tx;
}
