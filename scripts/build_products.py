"""Rebuild products.json with series grouping from source excel or existing json."""
import json
import re
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "server" / "data" / "products.json"

JUNK_NAME = re.compile(r"^상\s*품\s*명")


def strip_brand(name: str) -> str:
    return re.sub(r"^\[[^\]]+\]\s*", "", name).strip()


def extract_brand(name: str) -> str:
    m = re.match(r"\[([^\]]+)\]", name)
    return m.group(1).strip() if m else "기타"


def extract_series(name: str, brand: str) -> str:
    core = strip_brand(name)

    # trailing SKU like KDIC-18S, RXFS-TP871A+RXFS-G871
    core = re.sub(r"\s+[A-Z]{2,}[A-Z0-9\-+]*$", "", core)

    # parenthetical variants (A형), (리뉴얼) etc — keep content if it's the only differentiator later
    core = re.sub(r"\([^)]*\)", "", core)

    # set / piece counts
    core = re.sub(r"\d+\s*종\s*세트", "", core)
    core = re.sub(r"\d+\s*종", "", core)
    core = re.sub(r"\*\s*\d+\s*개", "", core)
    core = re.sub(r"\d+\s*P\b", "", core, flags=re.I)

    # sizes: 18cm, _28cm, 3500ml, 3kg, 1.8L
    core = re.sub(r"_?\d+(?:\.\d+)?\s*cm", "", core, flags=re.I)
    core = re.sub(r"\d+(?:\.\d+)?\s*ml", "", core, flags=re.I)
    core = re.sub(r"\d+(?:\.\d+)?\s*L\b", "", core, flags=re.I)
    core = re.sub(r"\d+(?:\.\d+)?\s*kg", "", core, flags=re.I)

    # capacity leftovers like + 2.5L already stripped; clean operators
    core = re.sub(r"[+_]+", " ", core)

    # common trailing cookware type words that vary within a line
    core = re.sub(
        r"(편수냄비|양수냄비|전골냄비|곰솥냄비|냄비|프라이팬|궁중팬|웍|그릴팬|"
        r"사각팬|미니사각팬|냄비\s*세트|세트)\s*$",
        "",
        core,
    )

    # if still ends with 냄비/팬 after set wording
    core = re.sub(r"(냄비|프라이팬|팬)\s*$", "", core)

    core = re.sub(r"\s+", " ", core).strip(" -_/·")

    if not core:
        return brand
    return f"{brand} · {core}"


def load_source() -> list[dict]:
    if OUT.exists():
        return json.loads(OUT.read_text(encoding="utf-8"))
    raise SystemExit(f"missing {OUT}")


def main() -> None:
    raw = load_source()
    products = []
    for p in raw:
        name = (p.get("name") or "").strip()
        if not name or JUNK_NAME.match(name):
            continue
        brand = p.get("brand") or extract_brand(name)
        if brand == "기타" and name.startswith("["):
            brand = extract_brand(name)
        series = extract_series(name, brand)
        products.append(
            {
                **{k: v for k, v in p.items() if k not in ("series", "brand")},
                "id": p.get("id") or f"p{len(products)+1:04d}",
                "brand": brand,
                "series": series,
            }
        )

    OUT.write_text(json.dumps(products, ensure_ascii=False, indent=2), encoding="utf-8")

    counts = Counter(p["series"] for p in products)
    multi = [(k, c) for k, c in counts.most_common() if c > 1]
    print(f"products={len(products)} series={len(counts)} multi={len(multi)}")
    for k, c in multi[:25]:
        print(f"  {c:2d}  {k}")
        for p in products:
            if p["series"] == k:
                print(f"      - {p['name']}")


if __name__ == "__main__":
    main()
