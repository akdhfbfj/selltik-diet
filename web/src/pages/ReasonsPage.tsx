import type { Product, ProductDecision } from "../types";
import { formatWon } from "../utils";

type SeriesPick = {
  series: string;
  items: Product[];
};

type Props = {
  sellerName: string;
  seriesList: SeriesPick[];
  decisionMap: Map<string, ProductDecision>;
  notice: string;
  error: string;
  saving: boolean;
  onSetSeriesReason: (series: string, reason: string) => void;
  onBack: () => void;
  onSave: () => void;
  onHome: () => void;
};

export function ReasonsPage({
  sellerName,
  seriesList,
  decisionMap,
  notice,
  error,
  saving,
  onSetSeriesReason,
  onBack,
  onSave,
  onHome,
}: Props) {
  const missing = seriesList.filter((s) => {
    const reason = decisionMap.get(s.items[0]?.id)?.reason ?? "";
    return !reason.trim();
  }).length;

  return (
    <main className="workspace">
      <header className="topbar">
        <div>
          <p className="brand brand--sm">물품 다이어트</p>
          <h1>{sellerName} · 선택 이유</h1>
          <p className="lede lede--inline">
            선택한 시리즈 {seriesList.length}개에만 이유를 적어 주세요.
          </p>
        </div>
        <div className="topbar__actions">
          <button type="button" className="btn btn--ghost" onClick={onHome}>
            나가기
          </button>
          <button type="button" className="btn btn--ghost" onClick={onBack}>
            ← 분류로
          </button>
          <button
            type="button"
            className="btn btn--primary"
            onClick={onSave}
            disabled={saving}
          >
            {saving ? "저장 중…" : "저장 완료"}
          </button>
        </div>
      </header>

      {(notice || error) && (
        <p className={error ? "msg msg--error" : "msg msg--ok"}>
          {error || notice}
        </p>
      )}

      {missing > 0 && (
        <p className="msg msg--warn">아직 이유 없는 시리즈 {missing}개</p>
      )}

      {seriesList.length === 0 ? (
        <p className="empty">
          선택된 시리즈가 없습니다. 분류 화면에서 먼저 골라 주세요.
        </p>
      ) : (
        <ul className="reason-list">
          {seriesList.map((group, index) => {
            const reason = decisionMap.get(group.items[0]?.id)?.reason ?? "";
            const prices = group.items
              .map((p) => p.sellPrice)
              .filter((v): v is number => v != null);
            const minSell = prices.length ? Math.min(...prices) : null;
            const maxSell = prices.length ? Math.max(...prices) : null;
            const priceLabel =
              minSell != null && maxSell != null
                ? minSell === maxSell
                  ? formatWon(minSell)
                  : `${formatWon(minSell)} ~ ${formatWon(maxSell)}`
                : "-";

            return (
              <li key={group.series} className="reason-card">
                <div className="reason-card__head">
                  <span className="rank">{index + 1}</span>
                  <div>
                    <p className="product__brand">구성 {group.items.length}개</p>
                    <h2>{group.series}</h2>
                    <p className="meta-line">판매가 {priceLabel}</p>
                    <ul className="series-sku-list">
                      {group.items.slice(0, 4).map((p) => (
                        <li key={p.id}>{p.name}</li>
                      ))}
                      {group.items.length > 4 && (
                        <li>외 {group.items.length - 4}개</li>
                      )}
                    </ul>
                  </div>
                </div>
                <label className="field">
                  <span>왜 이 시리즈를 살리고 싶나요?</span>
                  <textarea
                    value={reason}
                    rows={2}
                    placeholder="예: 라인 전체가 잘 팔리고 세트 구성이 다양해요"
                    onChange={(e) =>
                      onSetSeriesReason(group.series, e.target.value)
                    }
                  />
                </label>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
