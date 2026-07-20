import { useMemo, useState } from "react";
import { getSeriesStatus, groupProductsBySeries } from "../series";
import type { Product, Submission } from "../types";
import { formatMargin, formatWon } from "../utils";

type Props = {
  products: Product[];
  allProducts: Product[];
  removedSeries: string[];
  submissions: Submission[];
  busySeries: string | null;
  busyProductId: string | null;
  onRefresh: () => void;
  onHome: () => void;
  onRemoveSeries: (series: string) => void;
  onRestoreSeries: (series: string) => void;
  onRenameSeries: (from: string, to: string) => Promise<void> | void;
  onAssignProductSeries: (
    productId: string,
    series: string,
  ) => Promise<void> | void;
};

type SeriesRow = {
  series: string;
  itemCount: number;
  select: { seller: string; reason: string }[];
  hold: string[];
  hide: string[];
};

type AdminTab = "results" | "catalog" | "discontinued";

export function AdminPage({
  products,
  allProducts,
  removedSeries,
  submissions,
  busySeries,
  busyProductId,
  onRefresh,
  onHome,
  onRemoveSeries,
  onRestoreSeries,
  onRenameSeries,
  onAssignProductSeries,
}: Props) {
  const [tab, setTab] = useState<AdminTab>("catalog");
  const [query, setQuery] = useState("");
  const [seriesFilter, setSeriesFilter] = useState("전체");
  const [openId, setOpenId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [renamingSeries, setRenamingSeries] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [moveDrafts, setMoveDrafts] = useState<Record<string, string>>({});

  const removedSet = useMemo(() => new Set(removedSeries), [removedSeries]);

  const productGroups = useMemo(
    () => groupProductsBySeries(allProducts),
    [allProducts],
  );

  const allSeriesNames = useMemo(() => {
    const set = new Set(allProducts.map((p) => p.series));
    return [...set].sort((a, b) => a.localeCompare(b, "ko"));
  }, [allProducts]);

  const seriesOptions = useMemo(() => {
    const set = new Set(products.map((p) => p.series));
    return ["전체", ...[...set].sort((a, b) => a.localeCompare(b, "ko"))];
  }, [products]);

  const discontinuedGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...removedSeries]
      .sort((a, b) => a.localeCompare(b, "ko"))
      .map((series) => ({
        series,
        items: productGroups.get(series) ?? [],
      }))
      .filter((row) => {
        if (!q) return true;
        return (
          row.series.toLowerCase().includes(q) ||
          row.items.some((p) => p.name.toLowerCase().includes(q))
        );
      });
  }, [removedSeries, productGroups, query]);

  const catalogGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...productGroups.entries()]
      .map(([series, items]) => ({
        series,
        items,
        removed: removedSet.has(series),
      }))
      .filter((row) => {
        if (row.removed) return false;
        if (!q) return true;
        return (
          row.series.toLowerCase().includes(q) ||
          row.items.some((p) => p.name.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        if (b.items.length !== a.items.length) {
          return b.items.length - a.items.length;
        }
        return a.series.localeCompare(b.series, "ko");
      });
  }, [productGroups, removedSet, query]);

  const catalogStats = useMemo(() => {
    const totalSeries = catalogGroups.length;
    const totalItems = catalogGroups.reduce((n, g) => n + g.items.length, 0);
    return { totalSeries, totalItems };
  }, [catalogGroups]);

  const rows = useMemo(() => {
    const productGroups = groupProductsBySeries(products);
    const map = new Map<string, SeriesRow>();

    for (const [series, items] of productGroups.entries()) {
      map.set(series, {
        series,
        itemCount: items.length,
        select: [],
        hold: [],
        hide: [],
      });
    }

    for (const sub of submissions) {
      const decisionMap = new Map(sub.decisions.map((d) => [d.productId, d]));
      for (const [series, items] of productGroups.entries()) {
        const row = map.get(series);
        if (!row) continue;
        const status = getSeriesStatus(items, decisionMap);
        if (status === "select") {
          const reason =
            items
              .map((p) => decisionMap.get(p.id)?.reason)
              .find((r) => r?.trim())
              ?.trim() ?? "";
          row.select.push({ seller: sub.sellerName, reason });
        } else if (status === "hold") {
          row.hold.push(sub.sellerName);
        } else if (status === "hide") {
          row.hide.push(sub.sellerName);
        }
      }
    }

    return [...map.values()]
      .filter((r) => r.select.length + r.hold.length + r.hide.length > 0)
      .sort((a, b) => {
        if (b.select.length !== a.select.length) {
          return b.select.length - a.select.length;
        }
        return b.hide.length - a.hide.length;
      });
  }, [products, submissions]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (seriesFilter !== "전체" && r.series !== seriesFilter) return false;
      if (!q) return true;
      return (
        r.series.toLowerCase().includes(q) ||
        r.select.some((s) => s.seller.toLowerCase().includes(q))
      );
    });
  }, [rows, query, seriesFilter]);

  function toggleExpanded(seriesName: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(seriesName)) next.delete(seriesName);
      else next.add(seriesName);
      return next;
    });
  }

  function startRename(seriesName: string) {
    setRenamingSeries(seriesName);
    setRenameDraft(seriesName);
    setExpanded((prev) => new Set(prev).add(seriesName));
  }

  async function saveRename(from: string) {
    const to = renameDraft.trim();
    if (!to || to === from) {
      setRenamingSeries(null);
      return;
    }
    await onRenameSeries(from, to);
    setRenamingSeries(null);
    setExpanded((prev) => {
      const next = new Set(prev);
      next.delete(from);
      next.add(to);
      return next;
    });
  }

  async function saveMove(product: Product) {
    const next = (moveDrafts[product.id] ?? product.series).trim();
    if (!next || next === product.series) return;
    await onAssignProductSeries(product.id, next);
    setMoveDrafts((prev) => {
      const copy = { ...prev };
      delete copy[product.id];
      return copy;
    });
  }

  const activeSeriesCount = groupProductsBySeries(products).size;

  return (
    <main className="workspace">
      <header className="topbar">
        <div>
          <p className="brand brand--sm">물품 다이어트</p>
          <h1>관리자</h1>
          <p className="lede lede--inline">
            활성 시리즈 {activeSeriesCount}개 · 단종 {removedSeries.length}개 ·
            응답 {submissions.length}명
          </p>
        </div>
        <div className="topbar__actions">
          <button type="button" className="btn btn--ghost" onClick={onHome}>
            홈
          </button>
          <button type="button" className="btn btn--primary" onClick={onRefresh}>
            새로고침
          </button>
        </div>
      </header>

      <div className="tabs admin-tabs">
        <button
          type="button"
          className={tab === "catalog" ? "tab tab--on" : "tab"}
          onClick={() => {
            setTab("catalog");
            setQuery("");
          }}
        >
          시리즈 관리
        </button>
        <button
          type="button"
          className={tab === "discontinued" ? "tab tab--on" : "tab"}
          onClick={() => {
            setTab("discontinued");
            setQuery("");
          }}
        >
          단종 목록 ({removedSeries.length})
        </button>
        <button
          type="button"
          className={tab === "results" ? "tab tab--on" : "tab"}
          onClick={() => {
            setTab("results");
            setQuery("");
          }}
        >
          집계 결과
        </button>
      </div>

      <section className="toolbar">
        <input
          className="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={
            tab === "results"
              ? "시리즈 · 셀러 검색"
              : tab === "discontinued"
                ? "단종 시리즈 · 상품 검색"
                : "시리즈 · 상품 검색"
          }
        />
        {tab === "results" && (
          <select
            className="series-select"
            value={seriesFilter}
            onChange={(e) => setSeriesFilter(e.target.value)}
          >
            {seriesOptions.map((s) => (
              <option key={s} value={s}>
                {s === "전체" ? "시리즈 전체" : s}
              </option>
            ))}
          </select>
        )}
      </section>

      <datalist id="series-name-options">
        {allSeriesNames.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>

      {tab === "catalog" && (
        <>
          <p className="result-count">
            판매중 시리즈 {catalogStats.totalSeries}개 · 구성{" "}
            {catalogStats.totalItems}개 · 단종은「단종 목록」탭에서 복구
          </p>

          <div className="series-groups">
            {catalogGroups.map((group) => {
              const isOpen = expanded.has(group.series);
              const isRenaming = renamingSeries === group.series;
              return (
                <section
                  key={group.series}
                  className={`series-group ${
                    isOpen ? "series-group--open" : "series-group--closed"
                  }`}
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
                          className={`series-toggle__caret ${
                            isOpen ? "is-open" : ""
                          }`}
                          aria-hidden
                        />
                        <span className="series-group__label">
                          시리즈 · 구성 {group.items.length}개
                        </span>
                      </button>
                      {isRenaming ? (
                        <div className="series-rename">
                          <input
                            value={renameDraft}
                            onChange={(e) => setRenameDraft(e.target.value)}
                            list="series-name-options"
                            autoFocus
                            onKeyDown={(e) => {
                              if (e.key === "Enter") void saveRename(group.series);
                              if (e.key === "Escape") setRenamingSeries(null);
                            }}
                          />
                          <button
                            type="button"
                            className="btn btn--primary"
                            disabled={busySeries === group.series}
                            onClick={() => void saveRename(group.series)}
                          >
                            저장
                          </button>
                          <button
                            type="button"
                            className="btn btn--ghost"
                            onClick={() => setRenamingSeries(null)}
                          >
                            취소
                          </button>
                        </div>
                      ) : (
                        <h2>{group.series}</h2>
                      )}
                    </div>
                    <div className="status-btns status-btns--series">
                      <button
                        type="button"
                        className="edit"
                        disabled={busySeries === group.series}
                        onClick={() => startRename(group.series)}
                      >
                        이름
                      </button>
                      <button
                        type="button"
                        className="discontinued"
                        disabled={busySeries === group.series}
                        onClick={() => onRemoveSeries(group.series)}
                      >
                        {busySeries === group.series ? "…" : "단종"}
                      </button>
                    </div>
                  </header>

                  {isOpen && (
                    <ul className="product-list">
                      {group.items.map((product) => {
                        const draft = moveDrafts[product.id] ?? product.series;
                        const dirty = draft.trim() !== product.series;
                        return (
                          <li
                            key={product.id}
                            className="product product--compact product--editable"
                          >
                            <div className="product__main">
                              <h3>{product.name}</h3>
                              {product.description && (
                                <p className="product__desc">
                                  {product.description}
                                </p>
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
                              {product.seriesOverridden && product.autoSeries && (
                                <p className="override-hint">
                                  자동인식: {product.autoSeries}
                                </p>
                              )}
                              <div className="series-move">
                                <label>
                                  <span>시리즈 이동</span>
                                  <input
                                    value={draft}
                                    list="series-name-options"
                                    onChange={(e) =>
                                      setMoveDrafts((prev) => ({
                                        ...prev,
                                        [product.id]: e.target.value,
                                      }))
                                    }
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter" && dirty) {
                                        void saveMove(product);
                                      }
                                    }}
                                  />
                                </label>
                                <button
                                  type="button"
                                  className="btn btn--ghost"
                                  disabled={
                                    !dirty || busyProductId === product.id
                                  }
                                  onClick={() => void saveMove(product)}
                                >
                                  {busyProductId === product.id
                                    ? "저장 중…"
                                    : "이동"}
                                </button>
                              </div>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
        </>
      )}

      {tab === "discontinued" &&
        (discontinuedGroups.length === 0 ? (
          <p className="empty">단종된 시리즈가 없습니다.</p>
        ) : (
          <>
            <p className="result-count">
              단종 {discontinuedGroups.length}개 · 복구하면 셀러 목록에 다시
              표시됩니다
            </p>
            <div className="series-groups">
              {discontinuedGroups.map((group) => {
                const isOpen = expanded.has(group.series);
                return (
                  <section
                    key={group.series}
                    className={`series-group series-group--discontinued ${
                      isOpen ? "series-group--open" : "series-group--closed"
                    }`}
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
                            className={`series-toggle__caret ${
                              isOpen ? "is-open" : ""
                            }`}
                            aria-hidden
                          />
                          <span className="series-group__label">
                            단종 · 구성 {group.items.length}개
                          </span>
                        </button>
                        <h2>{group.series}</h2>
                      </div>
                      <div className="status-btns status-btns--series">
                        <button
                          type="button"
                          className="restore"
                          disabled={busySeries === group.series}
                          onClick={() => onRestoreSeries(group.series)}
                        >
                          {busySeries === group.series ? "…" : "복구"}
                        </button>
                      </div>
                    </header>

                    {isOpen &&
                      (group.items.length === 0 ? (
                        <p className="muted discontinued-empty">
                          연결된 상품이 없습니다. 복구해도 시리즈 관리에 상품이
                          보이지 않을 수 있습니다.
                        </p>
                      ) : (
                        <ul className="product-list">
                          {group.items.map((product) => (
                            <li
                              key={product.id}
                              className="product product--compact"
                            >
                              <div className="product__main">
                                <h3>{product.name}</h3>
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
                      ))}
                  </section>
                );
              })}
            </div>
          </>
        ))}

      {tab === "results" &&
        (submissions.length === 0 ? (
          <p className="empty">아직 제출된 분류가 없습니다.</p>
        ) : (
          <ul className="admin-list">
            {filtered.map((row) => {
              const open = openId === row.series;
              return (
                <li key={row.series} className="admin-row">
                  <button
                    type="button"
                    className="admin-row__head"
                    onClick={() => setOpenId(open ? null : row.series)}
                  >
                    <div>
                      <p className="product__brand">구성 {row.itemCount}개</p>
                      <h2>{row.series}</h2>
                    </div>
                    <div className="admin-badges">
                      <span className="badge badge--select">
                        선택 {row.select.length}
                      </span>
                      <span className="badge badge--hold">
                        보류 {row.hold.length}
                      </span>
                      <span className="badge badge--hide">
                        숨김 {row.hide.length}
                      </span>
                    </div>
                  </button>

                  {open && (
                    <div className="admin-row__body">
                      <section>
                        <h3>선택한 사람</h3>
                        {row.select.length === 0 ? (
                          <p className="muted">없음</p>
                        ) : (
                          <ul className="seller-reasons">
                            {row.select.map((s) => (
                              <li key={`${row.series}-${s.seller}`}>
                                <strong>{s.seller}</strong>
                                <span>{s.reason || "(이유 미작성)"}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </section>
                      <section>
                        <h3>보류</h3>
                        <p className="muted">
                          {row.hold.length ? row.hold.join(", ") : "없음"}
                        </p>
                      </section>
                      <section>
                        <h3>숨김</h3>
                        <p className="muted">
                          {row.hide.length ? row.hide.join(", ") : "없음"}
                        </p>
                      </section>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        ))}
    </main>
  );
}
