import type { Product, ProductDecision, Submission } from "./types";

const ADMIN_TOKEN_KEY = "product-diet-admin-token";
const SELLER_SESSION_KEY = "product-diet-seller-session";

export type SellerSession = {
  email: string;
  name: string;
};

export function getAdminToken(): string | null {
  return localStorage.getItem(ADMIN_TOKEN_KEY);
}

export function setAdminToken(token: string | null) {
  if (token) localStorage.setItem(ADMIN_TOKEN_KEY, token);
  else localStorage.removeItem(ADMIN_TOKEN_KEY);
}

export function getSellerSession(): SellerSession | null {
  const raw = localStorage.getItem(SELLER_SESSION_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as SellerSession;
  } catch {
    return null;
  }
}

export function setSellerSession(session: SellerSession | null) {
  if (session) localStorage.setItem(SELLER_SESSION_KEY, JSON.stringify(session));
  else localStorage.removeItem(SELLER_SESSION_KEY);
}

function adminHeaders(): HeadersInit {
  const token = getAdminToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function readError(res: Response, fallback: string) {
  try {
    const data = (await res.json()) as { error?: string };
    return data.error || fallback;
  } catch {
    return fallback;
  }
}

export async function registerSeller(input: {
  email: string;
  name: string;
  phone: string;
}): Promise<SellerSession> {
  const res = await fetch("/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error(await readError(res, "가입에 실패했습니다."));
  return res.json();
}

export async function loginSeller(input: {
  email: string;
  password: string;
}): Promise<SellerSession> {
  const res = await fetch("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error(await readError(res, "로그인에 실패했습니다."));
  return res.json();
}

export async function loginAdmin(password: string): Promise<string> {
  const res = await fetch("/api/auth/admin-login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password }),
  });
  if (!res.ok) throw new Error(await readError(res, "관리자 로그인 실패"));
  const data = (await res.json()) as { token: string };
  return data.token;
}

export async function fetchProducts(options?: {
  all?: boolean;
}): Promise<Product[]> {
  const qs = options?.all ? "?all=1" : "";
  const res = await fetch(`/api/products${qs}`, {
    headers: options?.all ? adminHeaders() : undefined,
  });
  if (!res.ok) throw new Error(await readError(res, "상품 목록을 불러오지 못했습니다."));
  return res.json();
}

export async function fetchRemovedSeries(): Promise<string[]> {
  const res = await fetch("/api/removed-series", { headers: adminHeaders() });
  if (!res.ok) throw new Error(await readError(res, "제외 시리즈를 불러오지 못했습니다."));
  return res.json();
}

export async function removeSeries(series: string): Promise<string[]> {
  const res = await fetch("/api/removed-series", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...adminHeaders() },
    body: JSON.stringify({ series }),
  });
  if (!res.ok) throw new Error(await readError(res, "시리즈 제외에 실패했습니다."));
  return res.json();
}

export async function restoreSeries(series: string): Promise<string[]> {
  const res = await fetch(
    `/api/removed-series/${encodeURIComponent(series)}`,
    { method: "DELETE", headers: adminHeaders() },
  );
  if (!res.ok) throw new Error(await readError(res, "시리즈 복구에 실패했습니다."));
  return res.json();
}

export async function assignProductSeries(
  productId: string,
  series: string,
): Promise<Product> {
  const res = await fetch(
    `/api/products/${encodeURIComponent(productId)}/series`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json", ...adminHeaders() },
      body: JSON.stringify({ series }),
    },
  );
  if (!res.ok) throw new Error(await readError(res, "시리즈 이동에 실패했습니다."));
  return res.json();
}

export async function renameSeries(
  from: string,
  to: string,
): Promise<{
  updated: number;
  removedSeries: string[];
  products: Product[];
}> {
  const res = await fetch("/api/series/rename", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...adminHeaders() },
    body: JSON.stringify({ from, to }),
  });
  if (!res.ok) throw new Error(await readError(res, "시리즈명 변경에 실패했습니다."));
  return res.json();
}

export async function fetchSubmission(
  email: string,
): Promise<Submission | null> {
  const res = await fetch(`/api/submissions/${encodeURIComponent(email)}`);
  if (!res.ok) throw new Error(await readError(res, "저장된 분류를 불러오지 못했습니다."));
  return res.json();
}

export async function saveSubmission(
  email: string,
  sellerName: string,
  decisions: ProductDecision[],
): Promise<Submission> {
  const res = await fetch(`/api/submissions/${encodeURIComponent(email)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sellerName, decisions }),
  });
  if (!res.ok) throw new Error(await readError(res, "저장에 실패했습니다."));
  return res.json();
}

export async function fetchAllSubmissions(): Promise<Submission[]> {
  const res = await fetch("/api/submissions", { headers: adminHeaders() });
  if (!res.ok) throw new Error(await readError(res, "집계 데이터를 불러오지 못했습니다."));
  return res.json();
}
