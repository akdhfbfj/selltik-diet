import json
import re
from collections import defaultdict

products = json.load(
    open(
        r"C:\Users\doc\Desktop\vibe-coding\물품 다이어트\server\data\products.json",
        encoding="utf-8",
    )
)


def strip_brand(name: str) -> str:
    return re.sub(r"^\[[^\]]+\]\s*", "", name)


def series_v2(p: dict) -> str:
    name = strip_brand(p["name"])
    m = re.split(r"\s*(?:\d+\s*cm|\d+종)", name, maxsplit=1)
    core = m[0].strip()
    core = re.sub(r"\s+[A-Z]{2,}[A-Z0-9\-]+$", "", core)
    return f"{p['brand']} · {core}" if core else p["brand"]


groups: dict[str, list[str]] = defaultdict(list)
for p in products:
    groups[series_v2(p)].append(p["name"])

print("groups", len(groups))
multi = sorted(groups.items(), key=lambda x: -len(x[1]))
for k, v in multi[:50]:
    print(f"--- {k} ({len(v)})")
    for n in v[:10]:
        print("  ", n)
    if len(v) > 10:
        print("  ...")
print("singles", sum(1 for v in groups.values() if len(v) == 1))
print("multi", sum(1 for v in groups.values() if len(v) > 1))
