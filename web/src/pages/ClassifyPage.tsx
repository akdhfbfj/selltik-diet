import { useMemo, useState } from "react";
import { getSeriesStatus } from "../series";
import type { FilterTab, Product, ProductDecision, Status } from "../types";
import { formatMargin, formatWon } from "../utils";

type Props = {
  sellerName: string;
  products: Product[];
  decisionMap: Map<string, ProductDecision>;
  counts: {
    select: number;
    hold: number;
    hide: number;
    unset: number;
    mixed: number;
    total: number;
  };
  selectLimit: number;
  notice: string;
  error: string;
  saving: boolean;
  onSetSeriesStatus: (series: string, status: Status) => void;
  onSave: () => void;
  onNext: () => void;
  onHome: () => void;
};

const TABS: { id: FilterTab; label: string }[] = [
  { id: "all", label: "전체" },
  { id: "unset", label: "미분류" },
  { id: "select", label: "선택" },
  { id: "hold", label: "보류" },
  { id: "hide", label: "숨김" },
];

type SeriesGroup = {
  series: string;
  items: Product[];
};

export function ClassifyPage({
  sellerName,
  products,
  decisionMap,
  counts,
  selectLimit,
  notice,
  error,
  saving,
  onSetSeriesStatus,
  onSave,
  onNext,
  onHome,
}: Props) {
  const [query, setQuery] = useState("");
  const [brand, setBrand] = useState("전체");
  const [series, setSeries] = useState("전체");
  const [tab, setTab] = useState<FilterTab>("all");
  const [showHiddenInline, setShowHiddenInline] = useState(false);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());

  function toggleExpanded(seriesName: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(seriesName)) next.delete(seriesName);
      else next.add(seriesName);
      return next;
    });
  }

  const brands = useMemo(() => {
    const set = new Set(products.map((p) => p.brand));
    return ["전체", ...[...set].sort((a, b) => a.localeCompare(b, "ko"))];
  }, [products]);

  const seriesOptions = useMemo(() => {
    const scoped =
      brand === "전체"
        ? products
        : products.filter((p) => p.brand === brand);
    const countsMap = new Map<string, number>();
    for (const p of scoped) {
      countsMap.set(p.series, (countsMap.get(p.series) ?? 0) + 1);
    }
    return [...countsMap.entries()].sort((a, b) => {
      if (b[1] !== a[1]) return b[1] - a[1];
      return a[0].localeCompare(b[0], "ko");
    });
  }, [products, brand]);

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const map = new Map<string, Product[]>();

    for (const p of products) {
      if (brand !== "전체" && p.brand !== brand) continue;
      if (series !== "전체" && p.series !== series) continue;
      if (
        q &&
        !p.name.toLowerCase().includes(q) &&
        !p.brand.toLowerCase().includes(q) &&
        !p.series.toLowerCase().includes(q) &&
        !p.description.toLowerCase().includes(q)
      ) {
        continue;
      }
      const list = map.get(p.series) ?? [];
      list.push(p);
      map.set(p.series, list);
    }

    const result: SeriesGroup[] = [];
    for (const [name, items] of map.entries()) {
      const status = getSeriesStatus(items, decisionMap);
      if (tab === "unset" && status !== "unset" && status !== "mixed") continue;
      if (tab === "select" && status !== "select") continue;
      if (tab === "hold" && status !== "hold") continue;
      if (tab === "hide" && status !== "hide") continue;
      if (tab === "all" && status === "hide" && !showHiddenInline) continue;
      result.push({ series: name, items });
    }

    result.sort((a, b) => {
      if (b.items.length !== a.items.length) {
        return b.items.length - a.items.length;
      }
      return a.series.localeCompare(b.series, "ko");
    });
    return result;
  }, [
    products,
    decisionMap,
    tab,
    brand,
    series,
    query,
    showHiddenInline,
  ]);

  const visibleProductCount = groups.reduce((n, g) => n + g.items.length, 0);

  function onBrandChange(next: string) {
    setBrand(next);
    setSeries("전체");
  }

  return (
    <main className="workspace">
      <header className="topbar">
        <div>
          <p className="brand brand--sm">물품 다이어트</p>
          <h1>{sellerName}님의 분류</h1>
          <p className="lede lede--inline">
            시리즈 단위로 선택 · 보류 · 숨김 (구성이 여러 개여도 1건)
          </p>
        </div>
        <div className="topbar__actions">
          <button type="button" className="btn btn--ghost" onClick={onHome}>
            나가기
          </button>
          <button
            type="button"
            className="btn btn--ghost"
            onClick={onSave}
            disabled={saving}
          >
            {saving ? "저장 중…" : "임시저장"}
          </button>
          <button
            type="button"
            className="btn btn--primary"
            onClick={onNext}
            disabled={counts.select === 0 || saving}
          >
            선택 이유 적기 →
          </button>
        </div>
      </header>

      <section className="stats">
        <div>
          <strong>{counts.select}</strong>
          <span>선택 시리즈 / {selectLimit}</span>
        </div>
        <div>
          <strong>{counts.hold}</strong>
          <span>보류 시리즈</span>
        </div>
        <div>
          <strong>{counts.hide}</strong>
          <span>숨김 시리즈</span>
        </div>
        <div>
          <strong>{counts.unset + counts.mixed}</strong>
          <span>미분류 시리즈</span>
        </div>
      </section>

      <section className="toolbar">
        <input
          className="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="상품명 · 시리즈 검색"
        />
        <select value={brand} onChange={(e) => onBrandChange(e.target.value)}>
          {brands.map((b) => (
            <option key={b} value={b}>
              {b === "전체" ? "브랜드 전체" : b}
            </option>
          ))}
        </select>
        <select
          className="series-select"
          value={series}
          onChange={(e) => setSeries(e.target.value)}
        >
          <option value="전체">시리즈 전체 ({counts.total})</option>
          {seriesOptions.map(([name, count]) => (
            <option key={name} value={name}>
              {name} ({count})
            </option>
          ))}
        </select>
        <div className="tabs">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              className={tab === t.id ? "tab tab--on" : "tab"}
              onClick={() => setTab(t.id)}
            >
              {t.label}
              {t.id === "select" && ` ${counts.select}`}
              {t.id === "hold" && ` ${counts.hold}`}
              {t.id === "hide" && ` ${counts.hide}`}
              {t.id === "unset" && ` ${counts.unset + counts.mixed}`}
            </button>
          ))}
        </div>
        {tab === "all" && (
          <label className="check">
            <input
              type="checkbox"
              checked={showHiddenInline}
              onChange={(e) => setShowHiddenInline(e.target.checked)}
            />
            숨김도 같이 보기
          </label>
        )}
      </section>

      {(notice || error) && (
        <p className={error ? "msg msg--error" : "msg msg--ok"}>
          {error || notice}
        </p>
      )}

      <p className="result-count">
        시리즈 {groups.length}개 · 구성 {visibleProductCount}개
      </p>

      <div className="series-groups">
        {groups.map((group) => {
          const status = getSeriesStatus(group.items, decisionMap);
          const isOpen = expanded.has(group.series);
          return (
            <section
              key={group.series}
              className={`series-group ${
                status !== "unset" && status !== "mixed"
                  ? `series-group--${status}`
                  : ""
              } ${isOpen ? "series-group--open" : "series-group--closed"}`}
            >
              <header className="series-group__head">
                <div className="series-group__title">
                  <button
                    type="button"
                    className="series-toggle"
                    aria-expanded={isOpen}
                    aria-label={
                      isOpen ? "구성 상세 접기" : "구성 상세 펼치기"
                    }
                    onClick={() => toggleExpanded(group.series)}
                  >
                    <span
                      className={`series-toggle__caret ${isOpen ? "is-open" : ""}`}
                      aria-hidden
                    />
                    <span className="series-group__label">
                      시리즈 · 구성 {group.items.length}개
                    </span>
                  </button>
                  <h2>{group.series}</h2>
                </div>
                <div className="status-btns status-btns--series" role="group">
                  <button
                    type="button"
                    className={status === "select" ? "on select" : "select"}
                    onClick={() => onSetSeriesStatus(group.series, "select")}
                  >
                    선택
                  </button>
                  <button
                    type="button"
                    className={status === "hold" ? "on hold" : "hold"}
                    onClick={() => onSetSeriesStatus(group.series, "hold")}
                  >
                    보류
                  </button>
                  <button
                    type="button"
                    className={status === "hide" ? "on hide" : "hide"}
                    onClick={() => onSetSeriesStatus(group.series, "hide")}
                  >
                    숨김
                  </button>
                </div>
              </header>
              {isOpen && (
                <ul className="product-list">
                  {group.items.map((product) => (
                    <li key={product.id} className="product product--compact">
                      <div className="product__main">
                        <h3>{product.name}</h3>
                        {product.description && (
                          <p className="product__desc">{product.description}</p>
                        )}
                        <dl className="meta">
                          <div>
                            <dt>판매가</dt>
                            <dd>{formatWon(product.sellPrice)}</dd>
                          </div>
                          <div>
                            <dt>이익</dt>
                            <dd>{formatWon(product.profit)}</dd>
                          </div>
                          <div>
                            <dt>이익률</dt>
                            <dd>{formatMargin(product.margin)}</dd>
                          </div>
                        </dl>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </main>
  );
}
