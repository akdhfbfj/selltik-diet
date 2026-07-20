import type { Product, ProductDecision, Status } from "./types";

export type SeriesStatus = Status | "mixed" | "unset";

export function groupProductsBySeries(products: Product[]): Map<string, Product[]> {
  const map = new Map<string, Product[]>();
  for (const p of products) {
    const list = map.get(p.series) ?? [];
    list.push(p);
    map.set(p.series, list);
  }
  return map;
}

export function getSeriesStatus(
  items: Product[],
  decisionMap: Map<string, ProductDecision>,
): SeriesStatus {
  const statuses = items.map((p) => decisionMap.get(p.id)?.status);
  const defined = statuses.filter((s): s is Status => Boolean(s));
  if (defined.length === 0) return "unset";
  if (defined.length < items.length) return "mixed";
  const first = defined[0];
  return defined.every((s) => s === first) ? first : "mixed";
}

export function countSeriesByStatus(
  products: Product[],
  decisionMap: Map<string, ProductDecision>,
) {
  const groups = groupProductsBySeries(products);
  let select = 0;
  let hold = 0;
  let hide = 0;
  let unset = 0;
  let mixed = 0;

  for (const items of groups.values()) {
    const status = getSeriesStatus(items, decisionMap);
    if (status === "select") select += 1;
    else if (status === "hold") hold += 1;
    else if (status === "hide") hide += 1;
    else if (status === "mixed") mixed += 1;
    else unset += 1;
  }

  return { select, hold, hide, unset, mixed, total: groups.size };
}

export function selectedSeriesList(
  products: Product[],
  decisionMap: Map<string, ProductDecision>,
) {
  const groups = groupProductsBySeries(products);
  return [...groups.entries()]
    .filter(([, items]) => getSeriesStatus(items, decisionMap) === "select")
    .map(([series, items]) => ({ series, items }))
    .sort((a, b) => a.series.localeCompare(b.series, "ko"));
}
