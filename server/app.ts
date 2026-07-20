import cors from "cors";
import express from "express";
import crypto from "node:crypto";
import {
  addRemovedSeries,
  deleteRemovedSeries,
  findSeller,
  getAdmin,
  getOverrides,
  getStorageMode,
  insertSeller,
  listRemovedSeries,
  listSubmissions,
  loadProductsFile,
  saveAdmin,
  saveOverrides,
  upsertSubmission,
  type ProductDecision,
  type Seller,
  type SeriesOverrides,
  type Submission,
} from "./store.js";

type Product = {
  id: string;
  name: string;
  series: string;
  [key: string]: unknown;
};

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

function digitsOnly(value: string) {
  return value.replace(/\D/g, "");
}

function phoneLast4(phone: string) {
  return digitsOnly(phone).slice(-4);
}

function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

async function requireAdmin(
  req: express.Request,
  res: express.Response,
): Promise<boolean> {
  const header = req.header("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) {
    res.status(401).json({ error: "관리자 로그인이 필요합니다." });
    return false;
  }
  const admin = await getAdmin();
  if (!admin.tokens.includes(token)) {
    res.status(401).json({
      error: "관리자 세션이 만료되었습니다. 다시 로그인해 주세요.",
    });
    return false;
  }
  return true;
}

function getBaseProducts(): Product[] {
  return loadProductsFile<Product[]>();
}

function applyOverrides(
  products: Product[],
  overrides: SeriesOverrides,
): Product[] {
  return products.map((p) => {
    const overridden = overrides[p.id]?.trim();
    return {
      ...p,
      series: overridden || p.series,
      autoSeries: p.series,
      seriesOverridden: Boolean(overridden && overridden !== p.series),
    };
  });
}

async function getEffectiveProducts() {
  return applyOverrides(getBaseProducts(), await getOverrides());
}

async function setOverride(productId: string, series: string) {
  const base = getBaseProducts().find((p) => p.id === productId);
  if (!base) return null;

  const overrides = await getOverrides();
  const nextSeries = series.trim();
  if (!nextSeries) return null;

  if (nextSeries === base.series) delete overrides[productId];
  else overrides[productId] = nextSeries;

  await saveOverrides(overrides);
  return applyOverrides([base], overrides)[0];
}

const app = express();
app.use(cors());
app.use(express.json({ limit: "2mb" }));

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    storage: getStorageMode(),
  });
});

app.post("/api/auth/register", async (req, res) => {
  try {
    const email = normalizeEmail(String(req.body?.email ?? ""));
    const name = String(req.body?.name ?? "").trim();
    const phone = String(req.body?.phone ?? "").trim();
    const password = phoneLast4(phone);

    if (!email || !isValidEmail(email)) {
      res.status(400).json({ error: "발주용 이메일을 올바르게 입력해 주세요." });
      return;
    }
    if (!name) {
      res.status(400).json({ error: "셀러 이름을 입력해 주세요." });
      return;
    }
    if (password.length !== 4) {
      res.status(400).json({
        error:
          "전화번호는 숫자 4자리 이상 입력해 주세요. (비밀번호 = 뒷 4자리)",
      });
      return;
    }

    if (await findSeller(email)) {
      res.status(409).json({ error: "이미 가입된 이메일입니다. 로그인해 주세요." });
      return;
    }

    const seller: Seller = {
      email,
      name,
      phone: digitsOnly(phone),
      password,
      createdAt: new Date().toISOString(),
    };
    await insertSeller(seller);
    res.json({ email: seller.email, name: seller.name });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "가입 처리 중 오류가 발생했습니다." });
  }
});

app.post("/api/auth/login", async (req, res) => {
  try {
    const email = normalizeEmail(String(req.body?.email ?? ""));
    const password = String(req.body?.password ?? "").trim();

    if (!email || !password) {
      res.status(400).json({ error: "이메일과 비밀번호를 입력해 주세요." });
      return;
    }

    const seller = await findSeller(email);
    if (!seller || seller.password !== password) {
      res.status(401).json({ error: "이메일 또는 비밀번호가 올바르지 않습니다." });
      return;
    }

    res.json({ email: seller.email, name: seller.name });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "로그인 처리 중 오류가 발생했습니다." });
  }
});

app.post("/api/auth/admin-login", async (req, res) => {
  try {
    const password = String(req.body?.password ?? "");
    const admin = await getAdmin();
    if (password !== admin.password) {
      res.status(401).json({ error: "관리자 비밀번호가 올바르지 않습니다." });
      return;
    }

    const token = crypto.randomBytes(24).toString("hex");
    admin.tokens = [...admin.tokens.slice(-20), token];
    await saveAdmin(admin);
    res.json({ token });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "관리자 로그인 중 오류가 발생했습니다." });
  }
});

app.get("/api/products", async (req, res) => {
  try {
    const products = await getEffectiveProducts();
    const includeAll = req.query.all === "1" || req.query.all === "true";
    if (includeAll) {
      if (!(await requireAdmin(req, res))) return;
      res.json(products);
      return;
    }
    const removed = new Set(await listRemovedSeries());
    res.json(products.filter((p) => !removed.has(p.series)));
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "상품 목록을 불러오지 못했습니다." });
  }
});

app.get("/api/removed-series", async (req, res) => {
  try {
    if (!(await requireAdmin(req, res))) return;
    res.json(await listRemovedSeries());
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "단종 목록을 불러오지 못했습니다." });
  }
});

app.post("/api/removed-series", async (req, res) => {
  try {
    if (!(await requireAdmin(req, res))) return;
    const series = String(req.body?.series ?? "").trim();
    if (!series) {
      res.status(400).json({ error: "시리즈 이름이 필요합니다." });
      return;
    }
    res.json(await addRemovedSeries(series));
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "단종 처리에 실패했습니다." });
  }
});

app.delete("/api/removed-series/:series", async (req, res) => {
  try {
    if (!(await requireAdmin(req, res))) return;
    const series = decodeURIComponent(req.params.series).trim();
    res.json(await deleteRemovedSeries(series));
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "단종 복구에 실패했습니다." });
  }
});

app.put("/api/products/:productId/series", async (req, res) => {
  try {
    if (!(await requireAdmin(req, res))) return;
    const productId = decodeURIComponent(req.params.productId);
    const series = String(req.body?.series ?? "").trim();
    if (!series) {
      res.status(400).json({ error: "시리즈 이름이 필요합니다." });
      return;
    }
    const updated = await setOverride(productId, series);
    if (!updated) {
      res.status(404).json({ error: "상품을 찾을 수 없습니다." });
      return;
    }
    res.json(updated);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "시리즈 이동에 실패했습니다." });
  }
});

app.post("/api/series/rename", async (req, res) => {
  try {
    if (!(await requireAdmin(req, res))) return;
    const from = String(req.body?.from ?? "").trim();
    const to = String(req.body?.to ?? "").trim();
    if (!from || !to) {
      res.status(400).json({ error: "변경 전/후 시리즈 이름이 필요합니다." });
      return;
    }
    if (from === to) {
      res.json({ updated: 0, products: await getEffectiveProducts() });
      return;
    }

    const overrides = await getOverrides();
    const base = getBaseProducts();
    const effective = applyOverrides(base, overrides);
    let updated = 0;

    for (const p of effective) {
      if (p.series !== from) continue;
      const baseSeries = base.find((b) => b.id === p.id)?.series ?? p.series;
      if (to === baseSeries) delete overrides[p.id];
      else overrides[p.id] = to;
      updated += 1;
    }

    await saveOverrides(overrides);

    const removed = await listRemovedSeries();
    if (removed.includes(from)) {
      await deleteRemovedSeries(from);
      await addRemovedSeries(to);
    }

    res.json({
      updated,
      removedSeries: await listRemovedSeries(),
      products: await getEffectiveProducts(),
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "시리즈명 변경에 실패했습니다." });
  }
});

app.get("/api/submissions", async (req, res) => {
  try {
    if (!(await requireAdmin(req, res))) return;
    res.json(await listSubmissions());
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "집계 데이터를 불러오지 못했습니다." });
  }
});

app.get("/api/submissions/:email", async (req, res) => {
  try {
    const email = normalizeEmail(decodeURIComponent(req.params.email));
    const submissions = await listSubmissions();
    const found = submissions.find((s) => s.email === email);
    res.json(found ?? null);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "저장된 분류를 불러오지 못했습니다." });
  }
});

app.put("/api/submissions/:email", async (req, res) => {
  try {
    const email = normalizeEmail(decodeURIComponent(req.params.email));
    const sellerName = String(req.body?.sellerName ?? "").trim();
    if (!email) {
      res.status(400).json({ error: "이메일이 필요합니다." });
      return;
    }

    const decisions = (req.body?.decisions ?? []) as ProductDecision[];
    if (!Array.isArray(decisions)) {
      res.status(400).json({ error: "decisions 형식이 올바르지 않습니다." });
      return;
    }

    const seller = await findSeller(email);
    const next: Submission = {
      email,
      sellerName: sellerName || seller?.name || email,
      updatedAt: new Date().toISOString(),
      decisions,
    };

    await upsertSubmission(next);
    res.json(next);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "저장에 실패했습니다." });
  }
});

export default app;
