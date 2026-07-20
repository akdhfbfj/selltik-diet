import { useEffect, useMemo, useState } from "react";
import {
  assignProductSeries,
  fetchAllSubmissions,
  fetchProducts,
  fetchRemovedSeries,
  fetchSubmission,
  getAdminToken,
  getSellerSession,
  loginAdmin,
  loginSeller,
  registerSeller,
  removeSeries,
  renameSeries,
  restoreSeries,
  saveSubmission,
  setAdminToken,
  setSellerSession,
} from "./api";
import { AdminPage } from "./pages/AdminPage";
import { ClassifyPage } from "./pages/ClassifyPage";
import { LoginPage } from "./pages/LoginPage";
import { ReasonsPage } from "./pages/ReasonsPage";
import {
  countSeriesByStatus,
  groupProductsBySeries,
  selectedSeriesList,
} from "./series";
import type { Product, ProductDecision, Status, Submission } from "./types";

type Step = "login" | "classify" | "reasons" | "admin";

const SELECT_LIMIT = 12;

function decisionsToMap(decisions: ProductDecision[]) {
  return new Map(decisions.map((d) => [d.productId, d]));
}

export default function App() {
  const [step, setStep] = useState<Step>("login");
  const [sellerEmail, setSellerEmail] = useState("");
  const [sellerName, setSellerName] = useState("");
  const [products, setProducts] = useState<Product[]>([]);
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [removedSeries, setRemovedSeries] = useState<string[]>([]);
  const [decisionMap, setDecisionMap] = useState<Map<string, ProductDecision>>(
    new Map(),
  );
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [loading, setLoading] = useState(true);
  const [authLoading, setAuthLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busySeries, setBusySeries] = useState<string | null>(null);
  const [busyProductId, setBusyProductId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function refreshCatalog() {
    const [active, all, removed] = await Promise.all([
      fetchProducts(),
      fetchProducts({ all: true }),
      fetchRemovedSeries(),
    ]);
    setProducts(active);
    setAllProducts(all);
    setRemovedSeries(removed);
  }

  useEffect(() => {
    let cancelled = false;

    async function boot() {
      setLoading(true);
      try {
        const active = await fetchProducts();
        if (cancelled) return;
        setProducts(active);

        if (getAdminToken()) {
          try {
            const [all, removed, data] = await Promise.all([
              fetchProducts({ all: true }),
              fetchRemovedSeries(),
              fetchAllSubmissions(),
            ]);
            if (cancelled) return;
            setAllProducts(all);
            setRemovedSeries(removed);
            setSubmissions(data);
            setStep("admin");
            return;
          } catch {
            setAdminToken(null);
          }
        }

        const seller = getSellerSession();
        if (seller) {
          try {
            const saved = await fetchSubmission(seller.email);
            if (cancelled) return;
            setSellerEmail(seller.email);
            setSellerName(seller.name);
            setDecisionMap(decisionsToMap(saved?.decisions ?? []));
            setStep("classify");
            return;
          } catch {
            setSellerSession(null);
          }
        }
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "불러오기 실패");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void boot();
    return () => {
      cancelled = true;
    };
  }, []);

  const counts = useMemo(
    () => countSeriesByStatus(products, decisionMap),
    [products, decisionMap],
  );

  const selectedSeries = useMemo(
    () => selectedSeriesList(products, decisionMap),
    [products, decisionMap],
  );

  async function enterSeller(session: { email: string; name: string }) {
    setAdminToken(null);
    setSellerSession(session);
    setSellerEmail(session.email);
    setSellerName(session.name);
    const saved = await fetchSubmission(session.email);
    setDecisionMap(decisionsToMap(saved?.decisions ?? []));
    setStep("classify");
  }

  async function handleLogin(email: string, password: string) {
    setError("");
    setAuthLoading(true);
    try {
      const session = await loginSeller({ email, password });
      await enterSeller(session);
    } catch (e) {
      setError(e instanceof Error ? e.message : "로그인 실패");
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleRegister(input: {
    email: string;
    name: string;
    phone: string;
  }) {
    setError("");
    setAuthLoading(true);
    try {
      const session = await registerSeller(input);
      await enterSeller(session);
    } catch (e) {
      setError(e instanceof Error ? e.message : "가입 실패");
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleAdmin(password: string) {
    setError("");
    setAuthLoading(true);
    try {
      const token = await loginAdmin(password);
      setSellerSession(null);
      setSellerEmail("");
      setSellerName("");
      setAdminToken(token);
      const [active, all, removed, data] = await Promise.all([
        fetchProducts(),
        fetchProducts({ all: true }),
        fetchRemovedSeries(),
        fetchAllSubmissions(),
      ]);
      setProducts(active);
      setAllProducts(all);
      setRemovedSeries(removed);
      setSubmissions(data);
      setStep("admin");
    } catch (e) {
      setError(e instanceof Error ? e.message : "관리자 화면을 열 수 없습니다.");
    } finally {
      setAuthLoading(false);
    }
  }

  async function openAdmin() {
    setError("");
    setLoading(true);
    try {
      const [active, all, removed, data] = await Promise.all([
        fetchProducts(),
        fetchProducts({ all: true }),
        fetchRemovedSeries(),
        fetchAllSubmissions(),
      ]);
      setProducts(active);
      setAllProducts(all);
      setRemovedSeries(removed);
      setSubmissions(data);
      setStep("admin");
    } catch (e) {
      setError(e instanceof Error ? e.message : "관리자 화면을 열 수 없습니다.");
      setStep("login");
      setAdminToken(null);
    } finally {
      setLoading(false);
    }
  }

  async function handleRemoveSeries(seriesName: string) {
    setBusySeries(seriesName);
    setError("");
    try {
      await removeSeries(seriesName);
      await refreshCatalog();
    } catch (e) {
      setError(e instanceof Error ? e.message : "시리즈 제외 실패");
    } finally {
      setBusySeries(null);
    }
  }

  async function handleRestoreSeries(seriesName: string) {
    setBusySeries(seriesName);
    setError("");
    try {
      await restoreSeries(seriesName);
      await refreshCatalog();
    } catch (e) {
      setError(e instanceof Error ? e.message : "시리즈 복구 실패");
    } finally {
      setBusySeries(null);
    }
  }

  async function handleRenameSeries(from: string, to: string) {
    setBusySeries(from);
    setError("");
    try {
      const result = await renameSeries(from, to);
      setAllProducts(result.products);
      setRemovedSeries(result.removedSeries);
      const active = await fetchProducts();
      setProducts(active);
    } catch (e) {
      setError(e instanceof Error ? e.message : "시리즈명 변경 실패");
    } finally {
      setBusySeries(null);
    }
  }

  async function handleAssignProductSeries(productId: string, series: string) {
    setBusyProductId(productId);
    setError("");
    try {
      await assignProductSeries(productId, series);
      await refreshCatalog();
    } catch (e) {
      setError(e instanceof Error ? e.message : "시리즈 이동 실패");
    } finally {
      setBusyProductId(null);
    }
  }

  function setSeriesStatus(seriesName: string, status: Status) {
    const groups = groupProductsBySeries(products);
    const items = groups.get(seriesName);
    if (!items?.length) return;

    setDecisionMap((prev) => {
      const next = new Map(prev);
      const currentStatuses = items.map((p) => next.get(p.id)?.status);
      const allSame =
        currentStatuses.every((s) => s === status) &&
        currentStatuses.length === items.length;

      if (allSame) {
        for (const p of items) next.delete(p.id);
        setNotice("");
        return next;
      }

      if (status === "select") {
        const selectedSeriesNames = new Set<string>();
        for (const p of products) {
          if (p.series === seriesName) continue;
          if (next.get(p.id)?.status === "select") {
            selectedSeriesNames.add(p.series);
          }
        }
        if (selectedSeriesNames.size >= SELECT_LIMIT) {
          setNotice(`선택은 시리즈 기준 최대 ${SELECT_LIMIT}개까지 가능합니다.`);
          return prev;
        }
      }

      setNotice("");
      const sharedReason =
        status === "select"
          ? (items.map((p) => next.get(p.id)?.reason).find((r) => r?.trim()) ??
            "")
          : undefined;

      for (const p of items) {
        next.set(p.id, {
          productId: p.id,
          status,
          reason: sharedReason,
        });
      }

      return next;
    });
  }

  function setSeriesReason(seriesName: string, reason: string) {
    setDecisionMap((prev) => {
      const next = new Map(prev);
      for (const p of products) {
        if (p.series !== seriesName) continue;
        const current = next.get(p.id);
        if (!current || current.status !== "select") continue;
        next.set(p.id, { ...current, reason });
      }
      return next;
    });
  }

  async function persist(nextStep?: Step) {
    if (!sellerEmail) return;
    setSaving(true);
    setError("");
    try {
      await saveSubmission(sellerEmail, sellerName, [...decisionMap.values()]);
      setNotice("저장되었습니다.");
      if (nextStep) setStep(nextStep);
    } catch (e) {
      setError(e instanceof Error ? e.message : "저장 실패");
    } finally {
      setSaving(false);
    }
  }

  function goHome() {
    setStep("login");
    setNotice("");
    setError("");
    setSellerSession(null);
    setAdminToken(null);
    setSellerEmail("");
    setSellerName("");
  }

  if (loading) {
    return (
      <div className="boot">
        <p>불러오는 중…</p>
      </div>
    );
  }

  return (
    <div className="app-shell">
      {step === "login" && (
        <LoginPage
          productCount={products.length}
          error={error}
          loading={authLoading}
          onLogin={handleLogin}
          onRegister={handleRegister}
          onAdmin={handleAdmin}
        />
      )}

      {step === "classify" && (
        <ClassifyPage
          sellerName={sellerName}
          products={products}
          decisionMap={decisionMap}
          counts={counts}
          selectLimit={SELECT_LIMIT}
          notice={notice}
          error={error}
          saving={saving}
          onSetSeriesStatus={setSeriesStatus}
          onSave={() => persist()}
          onNext={() => persist("reasons")}
          onHome={goHome}
        />
      )}

      {step === "reasons" && (
        <ReasonsPage
          sellerName={sellerName}
          seriesList={selectedSeries}
          decisionMap={decisionMap}
          notice={notice}
          error={error}
          saving={saving}
          onSetSeriesReason={setSeriesReason}
          onBack={() => setStep("classify")}
          onSave={() => persist()}
          onHome={goHome}
        />
      )}

      {step === "admin" && (
        <>
          {error && <p className="msg msg--error workspace-msg">{error}</p>}
          <AdminPage
            products={products}
            allProducts={allProducts}
            removedSeries={removedSeries}
            submissions={submissions}
            busySeries={busySeries}
            busyProductId={busyProductId}
            onRefresh={openAdmin}
            onHome={goHome}
            onRemoveSeries={handleRemoveSeries}
            onRestoreSeries={handleRestoreSeries}
            onRenameSeries={handleRenameSeries}
            onAssignProductSeries={handleAssignProductSeries}
          />
        </>
      )}
    </div>
  );
}
