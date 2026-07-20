import admin from "firebase-admin";
import type { WriteBatch } from "firebase-admin/firestore";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(__dirname, "data");

export type Seller = {
  email: string;
  name: string;
  phone: string;
  password: string;
  createdAt: string;
};

export type ProductDecision = {
  productId: string;
  status: "select" | "hold" | "hide";
  reason?: string;
};

export type Submission = {
  email: string;
  sellerName: string;
  updatedAt: string;
  decisions: ProductDecision[];
};

export type AdminConfig = {
  password: string;
  tokens: string[];
};

export type SeriesOverrides = Record<string, string>;

export function isFirebaseEnabled() {
  return Boolean(
    process.env.FIREBASE_SERVICE_ACCOUNT ||
      process.env.GOOGLE_APPLICATION_CREDENTIALS,
  );
}

export function getStorageMode() {
  return isFirebaseEnabled() ? "firebase" : "local-file";
}

function getDb() {
  if (!admin.apps.length) {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
    if (raw) {
      const serviceAccount = JSON.parse(raw) as admin.ServiceAccount;
      admin.initializeApp({
        credential: admin.credential.cert(serviceAccount),
      });
    } else if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
      admin.initializeApp({
        credential: admin.credential.applicationDefault(),
      });
    } else {
      throw new Error(
        "FIREBASE_SERVICE_ACCOUNT 또는 GOOGLE_APPLICATION_CREDENTIALS 가 필요합니다.",
      );
    }
  }
  return admin.firestore();
}

function docIdFromEmail(email: string) {
  return email.trim().toLowerCase().replaceAll("/", "_");
}

function docIdFromSeries(series: string) {
  return Buffer.from(series, "utf8").toString("base64url");
}

function filePath(name: string) {
  return path.join(dataDir, name);
}

function readFileJson<T>(name: string, fallback: T): T {
  const target = filePath(name);
  if (!fs.existsSync(target)) return fallback;
  return JSON.parse(fs.readFileSync(target, "utf-8")) as T;
}

function writeFileJson(name: string, data: unknown) {
  fs.writeFileSync(filePath(name), JSON.stringify(data, null, 2), "utf-8");
}

/** Products catalog is always read from the bundled JSON file. */
export function loadProductsFile<T>(): T {
  return readFileJson("products.json", [] as T);
}

async function commitInChunks(ops: Array<(batch: WriteBatch) => void>) {
  const db = getDb();
  const chunkSize = 400;
  for (let i = 0; i < ops.length; i += chunkSize) {
    const batch = db.batch();
    for (const op of ops.slice(i, i + chunkSize)) op(batch);
    await batch.commit();
  }
}

export async function listSellers(): Promise<Seller[]> {
  if (!isFirebaseEnabled()) {
    return readFileJson<Seller[]>("sellers.json", []);
  }
  const snap = await getDb().collection("sellers").get();
  return snap.docs.map((doc) => {
    const d = doc.data();
    return {
      email: String(d.email ?? doc.id),
      name: String(d.name ?? ""),
      phone: String(d.phone ?? ""),
      password: String(d.password ?? ""),
      createdAt: String(d.createdAt ?? ""),
    };
  });
}

export async function insertSeller(seller: Seller): Promise<void> {
  if (!isFirebaseEnabled()) {
    const sellers = readFileJson<Seller[]>("sellers.json", []);
    sellers.push(seller);
    writeFileJson("sellers.json", sellers);
    return;
  }
  await getDb()
    .collection("sellers")
    .doc(docIdFromEmail(seller.email))
    .set({
      email: seller.email,
      name: seller.name,
      phone: seller.phone,
      password: seller.password,
      createdAt: seller.createdAt,
    });
}

export async function findSeller(email: string): Promise<Seller | null> {
  if (!isFirebaseEnabled()) {
    return (
      readFileJson<Seller[]>("sellers.json", []).find((s) => s.email === email) ??
      null
    );
  }
  const doc = await getDb()
    .collection("sellers")
    .doc(docIdFromEmail(email))
    .get();
  if (!doc.exists) return null;
  const d = doc.data()!;
  return {
    email: String(d.email ?? email),
    name: String(d.name ?? ""),
    phone: String(d.phone ?? ""),
    password: String(d.password ?? ""),
    createdAt: String(d.createdAt ?? ""),
  };
}

export async function getAdmin(): Promise<AdminConfig> {
  const envPassword = process.env.ADMIN_PASSWORD;
  if (!isFirebaseEnabled()) {
    const raw = readFileJson<Partial<AdminConfig>>("admin.json", {});
    return {
      password: envPassword || raw.password || "admin1234",
      tokens: Array.isArray(raw.tokens) ? raw.tokens : [],
    };
  }
  const doc = await getDb().collection("config").doc("admin").get();
  const d = doc.exists ? doc.data() : undefined;
  return {
    password: envPassword || String(d?.password ?? "admin1234"),
    tokens: Array.isArray(d?.tokens) ? (d.tokens as string[]) : [],
  };
}

export async function saveAdmin(config: AdminConfig): Promise<void> {
  const password =
    process.env.ADMIN_PASSWORD || config.password || "admin1234";
  if (!isFirebaseEnabled()) {
    writeFileJson("admin.json", { password, tokens: config.tokens });
    return;
  }
  await getDb().collection("config").doc("admin").set({
    password,
    tokens: config.tokens,
  });
}

export async function listRemovedSeries(): Promise<string[]> {
  if (!isFirebaseEnabled()) {
    return readFileJson<string[]>("removed-series.json", []);
  }
  const snap = await getDb().collection("removed_series").get();
  return snap.docs
    .map((doc) => String(doc.data().series ?? doc.id))
    .sort((a, b) => a.localeCompare(b, "ko"));
}

export async function addRemovedSeries(series: string): Promise<string[]> {
  if (!isFirebaseEnabled()) {
    const list = readFileJson<string[]>("removed-series.json", []);
    if (!list.includes(series)) {
      list.push(series);
      list.sort((a, b) => a.localeCompare(b, "ko"));
      writeFileJson("removed-series.json", list);
    }
    return list;
  }
  await getDb()
    .collection("removed_series")
    .doc(docIdFromSeries(series))
    .set({ series });
  return listRemovedSeries();
}

export async function deleteRemovedSeries(series: string): Promise<string[]> {
  if (!isFirebaseEnabled()) {
    const list = readFileJson<string[]>("removed-series.json", []).filter(
      (s) => s !== series,
    );
    writeFileJson("removed-series.json", list);
    return list;
  }
  await getDb()
    .collection("removed_series")
    .doc(docIdFromSeries(series))
    .delete();
  return listRemovedSeries();
}

export async function getOverrides(): Promise<SeriesOverrides> {
  if (!isFirebaseEnabled()) {
    return readFileJson<SeriesOverrides>("series-overrides.json", {});
  }
  const snap = await getDb().collection("series_overrides").get();
  const map: SeriesOverrides = {};
  for (const doc of snap.docs) {
    map[doc.id] = String(doc.data().series ?? "");
  }
  return map;
}

export async function saveOverrides(overrides: SeriesOverrides): Promise<void> {
  if (!isFirebaseEnabled()) {
    writeFileJson("series-overrides.json", overrides);
    return;
  }
  const db = getDb();
  const existing = await db.collection("series_overrides").listDocuments();
  const ops: Array<(batch: WriteBatch) => void> = [];
  for (const ref of existing) {
    ops.push((batch) => batch.delete(ref));
  }
  for (const [productId, series] of Object.entries(overrides)) {
    const ref = db.collection("series_overrides").doc(productId);
    ops.push((batch) => batch.set(ref, { series }));
  }
  await commitInChunks(ops);
}

export async function listSubmissions(): Promise<Submission[]> {
  if (!isFirebaseEnabled()) {
    return normalizeSubmissions(
      readFileJson<unknown[]>("submissions.json", []),
    );
  }
  const snap = await getDb().collection("submissions").get();
  return snap.docs.map((doc) => {
    const d = doc.data();
    return {
      email: String(d.email ?? doc.id),
      sellerName: String(d.sellerName ?? ""),
      updatedAt: String(d.updatedAt ?? ""),
      decisions: Array.isArray(d.decisions) ? d.decisions : [],
    };
  });
}

export async function upsertSubmission(submission: Submission): Promise<void> {
  if (!isFirebaseEnabled()) {
    const list = normalizeSubmissions(
      readFileJson<unknown[]>("submissions.json", []),
    );
    const idx = list.findIndex((s) => s.email === submission.email);
    if (idx >= 0) list[idx] = submission;
    else list.push(submission);
    writeFileJson("submissions.json", list);
    return;
  }
  await getDb()
    .collection("submissions")
    .doc(docIdFromEmail(submission.email))
    .set({
      email: submission.email,
      sellerName: submission.sellerName,
      updatedAt: submission.updatedAt,
      decisions: submission.decisions,
    });
}

function normalizeSubmissions(raw: unknown[]): Submission[] {
  return raw.map((item) => {
    const row = item as Partial<Submission> & { sellerName?: string };
    const sellerName = String(row.sellerName ?? "").trim();
    const email = String(row.email ?? sellerName)
      .trim()
      .toLowerCase();
    return {
      email,
      sellerName: sellerName || email,
      updatedAt: String(row.updatedAt ?? new Date().toISOString()),
      decisions: Array.isArray(row.decisions) ? row.decisions : [],
    };
  });
}
