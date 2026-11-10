"""Thu thập dữ liệu R1 qua SerpApi (SPEC 3.1): pha A (địa điểm), B (người đánh giá), C (lịch sử người dùng).

Dùng:
  python -m vivugo_ml.collect_serpapi quota
  python -m vivugo_ml.collect_serpapi A | B | C      # chạy từng pha (có cache, có thể chạy lại, tốn 0 nếu đã cache)
  python -m vivugo_ml.collect_serpapi build          # dựng items/interactions/data_summary từ cache (0 lượt)

Bảo mật: khoá API đọc từ backend/.env.local, không bao giờ in/ghi/log. Cache thô (có thể chứa tên, link hồ sơ)
chỉ nằm ở ml/data/raw (gitignored). File đã xử lý chỉ chứa user_key băm, không có tên/link/ảnh/văn bản đánh giá.
"""
from __future__ import annotations

import hashlib
import json
import os
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

import requests
from dotenv import dotenv_values

from . import config as C

ENDPOINT = "https://serpapi.com/search.json"
USAGE_LOG = C.RAW_DIR / "_usage_log.jsonl"
STATE_FILE = C.RAW_DIR / "_state.json"


# ----------------------------------------------------------------------------- infra
def _api_key() -> str:
    key = dotenv_values(C.ENV_BACKEND).get("SERPAPI_API_KEY")
    if not key:
        sys.exit("Thiếu SERPAPI_API_KEY trong backend/.env.local")
    return key.strip()


def _salt() -> str:
    salt = dotenv_values(C.ENV_ML).get("SALT")
    if not salt:
        sys.exit("Thiếu SALT trong ml/.env")
    return salt


def _key_of(params: dict) -> str:
    clean = {k: v for k, v in sorted(params.items()) if k != "api_key"}
    return hashlib.sha1(json.dumps(clean, sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:20]


def _cache_path(params: dict) -> Path:
    return C.RAW_DIR / f"{params['engine']}_{_key_of(params)}.json"


def quota() -> dict:
    r = requests.get("https://serpapi.com/account.json", params={"api_key": _api_key()}, timeout=30)
    r.raise_for_status()
    d = r.json()
    return {
        "plan": d.get("plan_name"),
        "searches_left": d.get("total_searches_left", d.get("plan_searches_left")),
        "this_month_usage": d.get("this_month_usage"),
        "plan_searches_left": d.get("plan_searches_left"),
        "extra_credits": d.get("extra_credits"),
    }


def _log(entry: dict) -> None:
    C.RAW_DIR.mkdir(parents=True, exist_ok=True)
    with USAGE_LOG.open("a", encoding="utf-8") as f:
        f.write(json.dumps({"ts": datetime.now(timezone.utc).isoformat(timespec="seconds"), **entry},
                           ensure_ascii=False) + "\n")


def phase_calls_used(phase: str) -> int:
    if not USAGE_LOG.exists():
        return 0
    n = 0
    for line in USAGE_LOG.read_text(encoding="utf-8").splitlines():
        e = json.loads(line)
        if e.get("phase") == phase and e.get("type") == "search" and e.get("status") == "ok":
            n += 1
    return n


class Stop(Exception):
    pass


def _check_phase_start(phase: str) -> int:
    q = quota()
    _log({"type": "quota", "phase": phase, **{k: q[k] for k in ("searches_left",)}})
    left = q["searches_left"]
    print(f"[{phase}] quota còn {left} lượt")
    if left is None or left < C.MIN_SEARCHES_LEFT:
        raise Stop(f"Quota còn {left} < {C.MIN_SEARCHES_LEFT}, dừng pha {phase}")
    return int(left)


def serp(phase: str, params: dict, *, budget: dict) -> dict | None:
    """Gọi SerpApi có cache. budget = {'left': int quota còn lại tạm tính}. Trả None nếu lỗi."""
    params = {**params, "hl": C.HL}
    if params["engine"] == "google_maps":
        params["gl"] = C.GL
    path = _cache_path(params)
    if path.exists():
        return json.loads(path.read_text(encoding="utf-8"))
    if phase_calls_used(phase) >= C.PHASE_CAPS[phase]:
        raise Stop(f"Đã chạm trần pha {phase} ({C.PHASE_CAPS[phase]})")
    if budget["left"] - 1 < C.MIN_SEARCHES_LEFT:
        raise Stop("Quota thấp")
    r = requests.get(ENDPOINT, params={**params, "api_key": _api_key()}, timeout=90)
    budget["left"] -= 1
    try:
        data = r.json()
    except Exception:
        data = {"error": f"HTTP {r.status_code} non-json"}
    status = "ok" if r.ok and "error" not in data else "error"
    _log({"type": "search", "phase": phase, "engine": params["engine"], "status": status,
          "http": r.status_code, "key": _key_of(params), "error": str(data.get("error", ""))[:200] or None})
    if status == "ok":
        C.RAW_DIR.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
        return data
    print(f"[{phase}] lỗi {params['engine']}: {str(data.get('error'))[:150]}")
    return None


# ----------------------------------------------------------------------------- phase A
def _place_record(p: dict, city_hint: str, group_hint: str) -> dict | None:
    gps = p.get("gps_coordinates") or {}
    lat, lng = gps.get("latitude"), gps.get("longitude")
    city = C.city_of(lat, lng, p.get("address"))
    pid = p.get("place_id") or p.get("data_id")
    if not pid or city is None:
        return None
    ty = p.get("type")
    types = list(p.get("types") or [])
    ty = ty if isinstance(ty, list) else ([ty] if ty else [])
    types = [t for t in ty + types if isinstance(t, str)]
    types = list(dict.fromkeys(types))
    return {
        "place_id": p.get("place_id") or "", "data_id": p.get("data_id") or "", "name": p.get("title") or "",
        "city": city, "types": types, "group": C.map_group(types, p.get("title", ""), group_hint),
        "lat": lat, "lng": lng, "rating": p.get("rating"), "reviews_count": p.get("reviews"),
        "price_level": _price_level(p), "opening_hours": _hours(p), "address": p.get("address"),
        "thumbnail": p.get("thumbnail"), "description": p.get("description") or "",
    }


def _price_level(p: dict) -> int | None:
    pr = p.get("price")
    if isinstance(pr, str) and pr.strip():
        pr = pr.strip()
        if set(pr) <= {"$", "₫", "€"}:
            return len(pr)
    lvl = p.get("price_level")  # có thể là '$$'
    if isinstance(lvl, str) and lvl and set(lvl) <= {"$", "₫"}:
        return len(lvl)
    return None


def _hours(p: dict) -> dict | None:
    out = {}
    if isinstance(p.get("hours"), str) and p["hours"].strip():
        out["summary"] = p["hours"].strip()
    if isinstance(p.get("operating_hours"), dict) and p["operating_hours"]:
        out["weekly"] = p["operating_hours"]
    return out or None


def phase_a() -> None:
    budget = {"left": _check_phase_start("A")}
    jobs = []
    for city in C.CITY_BOXES:
        for group, q in C.PHASE_A_QUERIES:
            jobs.append((city, group, f"{q} {C.CITY_LABELS[city]}"))
    for city, group, q in C.PHASE_A_EXTRA:
        jobs.append((city, group, q if C.CITY_LABELS[city] in q else f"{q} {C.CITY_LABELS[city]}"))
    try:
        for city, group, q in jobs:
            serp("A", {"engine": "google_maps", "type": "search", "q": q, "ll": C.SEARCH_CENTERS[city]},
                 budget=budget)
    except Stop as e:
        print("STOP:", e)
    print(f"Pha A: {phase_calls_used('A')} lượt đã dùng")


# ----------------------------------------------------------------------------- loaders from cache
def load_places() -> dict[str, dict]:
    """Đọc mọi phản hồi google_maps (pha A) từ cache -> {key: place record}. key = place_id (hoặc data_id)."""
    places: dict[str, dict] = {}
    for f in sorted(C.RAW_DIR.glob("google_maps_*.json")):
        if f.name.startswith(("google_maps_reviews_", "google_maps_contributor_")):
            continue
        d = json.loads(f.read_text(encoding="utf-8"))
        hint_q = (d.get("search_parameters") or {}).get("q", "")
        group_hint = next((g for g, q in C.PHASE_A_QUERIES if q in hint_q), None)
        results = d.get("local_results") or ([d["place_results"]] if d.get("place_results") else [])
        for p in results:
            rec = _place_record(p, "", group_hint or "other")
            if rec:
                places.setdefault(rec["place_id"] or rec["data_id"], rec)
    return places


def _reviewer_id(user: dict) -> str | None:
    cid = user.get("contributor_id")
    if cid:
        return str(cid)
    link = user.get("link") or ""
    for part in link.split("/"):
        if part.isdigit() and len(part) > 15:
            return part
    return None


# ----------------------------------------------------------------------------- phase B
def select_places_for_b(places: dict[str, dict], n: int) -> list[dict]:
    """Chọn địa điểm đông đánh giá nhất, xoay vòng theo (thành phố, nhóm) để trải đều. Bỏ nhóm stay."""
    buckets: dict[tuple, list[dict]] = {}
    for p in places.values():
        if p["group"] == "stay" or not p["data_id"] or not p.get("reviews_count"):
            continue
        buckets.setdefault((p["city"], p["group"]), []).append(p)
    for lst in buckets.values():
        lst.sort(key=lambda x: -(x["reviews_count"] or 0))
    chosen, i = [], 0
    keys = sorted(buckets, key=lambda k: -(buckets[k][0]["reviews_count"] or 0))
    while len(chosen) < n and any(len(buckets[k]) > i for k in keys):
        for k in keys:
            if len(buckets[k]) > i and len(chosen) < n:
                chosen.append(buckets[k][i])
        i += 1
    return chosen


def phase_b() -> None:
    places = load_places()
    budget = {"left": _check_phase_start("B")}
    sel = select_places_for_b(places, C.PHASE_CAPS["B"])
    print(f"Pha B: chọn {len(sel)} địa điểm")
    try:
        for p in sel:
            serp("B", {"engine": "google_maps_reviews", "data_id": p["data_id"], "sort_by": "newestFirst"},
                 budget=budget)
    except Stop as e:
        print("STOP:", e)
    print(f"Pha B: {phase_calls_used('B')} lượt đã dùng")


def load_candidates() -> list[dict]:
    """Người đánh giá từ cache pha B (chỉ giữ metadata cần để xếp ưu tiên)."""
    seen: dict[str, dict] = {}
    for f in sorted(C.RAW_DIR.glob("google_maps_reviews_*.json")):
        d = json.loads(f.read_text(encoding="utf-8"))
        for rv in d.get("reviews") or []:
            u = rv.get("user") or {}
            cid = _reviewer_id(u)
            if not cid:
                continue
            txt = rv.get("snippet") or rv.get("extracted_snippet", {}).get("original") or ""
            cur = seen.setdefault(cid, {"cid": cid, "local_guide": bool(u.get("local_guide")),
                                        "n_reviews": int(u.get("reviews") or 0), "vi": 0, "seen": 0})
            cur["vi"] += C.is_vietnamese(txt)
            cur["seen"] += 1
            cur["local_guide"] |= bool(u.get("local_guide"))
            cur["n_reviews"] = max(cur["n_reviews"], int(u.get("reviews") or 0))
    return list(seen.values())


def rank_candidates(c: list[dict]) -> list[dict]:
    # Cần lịch sử đủ dài (>=3 trong vùng) -> ưu tiên người có nhiều đánh giá; người Việt & Local Guide lên trước.
    def score(x):
        return (x["vi"] > 0) * 3 + x["local_guide"] * 2 + min(x["n_reviews"], 100) / 50.0 + (x["n_reviews"] >= 5)
    return sorted(c, key=lambda x: -score(x))


# ----------------------------------------------------------------------------- phase C
def phase_c(limit: int | None = None) -> None:
    cands = rank_candidates(load_candidates())
    print(f"Pha C: {len(cands)} người ứng viên")
    budget = {"left": _check_phase_start("C")}
    try:
        for c in cands:
            if phase_calls_used("C") >= C.PHASE_CAPS["C"] or (limit is not None and phase_calls_used("C") >= limit):
                break
            d = serp("C", {"engine": "google_maps_contributor_reviews", "contributor_id": c["cid"]},
                     budget=budget)
            if d is None and phase_calls_used("C") == 0 and not any(C.RAW_DIR.glob("google_maps_contributor_*")):
                print("Engine contributor lỗi ở lượt đầu: DỪNG pha C để báo cáo.")
                break
    except Stop as e:
        print("STOP:", e)
    print(f"Pha C: {phase_calls_used('C')} lượt đã dùng")


# ----------------------------------------------------------------------------- build processed
_REL = {"giây": 1 / 86400, "phút": 1 / 1440, "giờ": 1 / 24, "ngày": 1, "tuần": 7, "tháng": 30, "năm": 365,
        "second": 1 / 86400, "minute": 1 / 1440, "hour": 1 / 24, "day": 1, "week": 7, "month": 30, "year": 365}


def parse_date(rv: dict, fetched: datetime) -> str | None:
    iso = rv.get("iso_date") or rv.get("iso_date_of_last_edit")
    if iso:
        return str(iso)[:10]
    rel = (rv.get("date") or "").lower()
    if not rel:
        return None
    num = 1
    for tok in rel.split():
        if tok.isdigit():
            num = int(tok)
            break
    for unit, days in _REL.items():
        if unit in rel:
            return (fetched - timedelta(days=num * days)).date().isoformat()
    return None


def build() -> dict:
    import pandas as pd

    salt = _salt()
    places = load_places()
    by_data = {p["data_id"]: p for p in places.values() if p["data_id"]}
    uk = lambda cid: hashlib.sha256((salt + cid).encode()).hexdigest()[:24]  # noqa: E731

    rows = []  # interactions
    new_places: dict[str, dict] = {}
    for f in sorted(C.RAW_DIR.glob("google_maps_contributor_reviews_*.json")):
        d = json.loads(f.read_text(encoding="utf-8"))
        cid = (d.get("search_parameters") or {}).get("contributor_id")
        if not cid:
            continue
        fetched = datetime.fromtimestamp(f.stat().st_mtime, timezone.utc)
        local_guide = bool((d.get("contributor") or d.get("user") or {}).get("local_guide"))
        for rv in d.get("contributor_reviews") or d.get("reviews") or []:
            pl = rv.get("place_info") or rv.get("place") or {}
            gps = pl.get("gps_coordinates") or {}
            city = C.city_of(gps.get("latitude"), gps.get("longitude"), pl.get("address"))
            if city is None:
                continue
            known = by_data.get(pl.get("data_id"))
            pid = pl.get("place_id") or (known["place_id"] if known else None) or pl.get("data_id")
            rating = rv.get("rating")
            if not pid or rating is None:
                continue
            txt = rv.get("snippet") or rv.get("extracted_snippet", {}).get("original") or rv.get("description") or ""
            types = list(pl.get("types") or []) + ([pl["type"]] if pl.get("type") else [])
            if not known and pid not in places and pid not in new_places:
                new_places[pid] = {
                    "place_id": pl.get("place_id") or "", "data_id": pl.get("data_id") or "", "name": pl.get("title") or pl.get("name") or "",
                    "city": city, "types": types, "group": C.map_group(types, pl.get("title") or pl.get("name") or ""),
                    "lat": gps.get("latitude"), "lng": gps.get("longitude"), "rating": None, "reviews_count": None,
                    "price_level": None, "opening_hours": None, "address": pl.get("address"), "thumbnail": None,
                    "description": "", "source": "contributor",
                }
            rows.append({"user_key": uk(str(cid)), "place_id": pid, "rating": float(rating),
                         "date": parse_date(rv, fetched), "is_vi": C.is_vietnamese(txt),
                         "review_len": len(txt), "is_local_guide": int(local_guide)})

    # Phase B reviews chính là tương tác trong vùng (cùng người, địa điểm đã biết) -> thêm luôn
    for f in sorted(C.RAW_DIR.glob("google_maps_reviews_*.json")):
        d = json.loads(f.read_text(encoding="utf-8"))
        dataid = (d.get("search_parameters") or {}).get("data_id")
        fetched = datetime.fromtimestamp(f.stat().st_mtime, timezone.utc)
        place = next((p for p in places.values() if p["data_id"] == dataid), None)
        if not place:
            continue
        for rv in d.get("reviews") or []:
            u = rv.get("user") or {}
            cid = _reviewer_id(u)
            if not cid or rv.get("rating") is None:
                continue
            txt = rv.get("snippet") or rv.get("extracted_snippet", {}).get("original") or ""
            rows.append({"user_key": uk(cid), "place_id": place["place_id"] or place["data_id"],
                         "rating": float(rv["rating"]), "date": parse_date(rv, fetched), "is_vi": C.is_vietnamese(txt),
                         "review_len": len(txt), "is_local_guide": int(bool(u.get("local_guide")))})

    inter = pd.DataFrame(rows, columns=["user_key", "place_id", "rating", "date", "is_vi", "review_len",
                                        "is_local_guide"])
    inter = inter.sort_values(["user_key", "place_id", "review_len"], ascending=[True, True, False])
    inter = inter.drop_duplicates(["user_key", "place_id"]).reset_index(drop=True)

    allp = {**{k: {**v, "source": "serpapi_maps"} for k, v in places.items()}, **new_places}
    items = pd.DataFrame(list(allp.values()))
    items["place_key"] = items["place_id"].where(items["place_id"] != "", items["data_id"])
    items = items.drop_duplicates("place_key")
    items["google_types"] = items["types"].apply(lambda t: json.dumps(t, ensure_ascii=False))
    items["opening_hours"] = items["opening_hours"].apply(lambda h: json.dumps(h, ensure_ascii=False) if h else None)
    items["type"] = items["group"].map(C.item_type)
    items = items.rename(columns={"thumbnail": "thumbnail_url"})
    items = items[["place_key", "place_id", "data_id", "name", "city", "group", "type", "google_types", "lat", "lng", "rating",
                   "reviews_count", "price_level", "opening_hours", "address", "thumbnail_url", "description",
                   "source"]].rename(columns={"place_key": "key"})
    # interactions refer to place_id; keep only those resolvable
    inter = inter[inter["place_id"].isin(set(items["key"]) | set(items["place_id"]) | set(items["data_id"]))]

    C.PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    items.to_csv(C.PROCESSED_DIR / "items.csv", index=False, encoding="utf-8")
    try:
        items.to_parquet(C.PROCESSED_DIR / "items.parquet", index=False)
    except Exception as e:  # pyarrow có thể thiếu
        print("parquet bỏ qua:", e)
    # Bản JSON cho script nhập catalog (backend/prisma/import-ml-places.mjs); không chứa dữ liệu người dùng.
    (C.PROCESSED_DIR / "items.json").write_text(
        items.where(items.notna(), None).to_json(orient="records", force_ascii=False), encoding="utf-8")
    inter.to_csv(C.PROCESSED_DIR / "interactions.csv", index=False, encoding="utf-8")
    summary = summarize(items, inter)
    C.REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    (C.REPORTS_DIR / "data_summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2),
                                                     encoding="utf-8")
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    return summary


def summarize(items, inter) -> dict:
    per_user = inter.groupby("user_key").size()
    usage = {}
    if USAGE_LOG.exists():
        for line in USAGE_LOG.read_text(encoding="utf-8").splitlines():
            e = json.loads(line)
            if e.get("type") == "search" and e.get("status") == "ok":
                usage[e["phase"]] = usage.get(e["phase"], 0) + 1
    last_quota = None
    if USAGE_LOG.exists():
        for line in USAGE_LOG.read_text(encoding="utf-8").splitlines():
            e = json.loads(line)
            if e.get("type") == "quota":
                last_quota = e.get("searches_left")
    q_now = None
    try:
        q_now = quota()["searches_left"]
    except Exception:
        q_now = last_quota
    ex_lodging = items[items["group"] != "stay"]
    return {
        "items_total": int(len(items)),
        "items_by_city": items["city"].value_counts().to_dict(),
        "items_by_group": items["group"].value_counts().to_dict(),
        "items_by_city_group": {c: g["group"].value_counts().to_dict() for c, g in items.groupby("city")},
        "items_non_lodging": int(len(ex_lodging)),
        "users": int(per_user.size),
        "users_ge3_in_region": int((per_user >= 3).sum()),
        "users_ge5_in_region": int((per_user >= 5).sum()),
        "interactions": int(len(inter)),
        "interactions_per_user_median": float(per_user.median()) if len(per_user) else 0,
        "pct_vietnamese": round(float(inter["is_vi"].mean() * 100), 1) if len(inter) else 0,
        "users_ge3_pct_vietnamese_reviews": round(
            float(inter[inter["user_key"].isin(per_user[per_user >= 3].index)]["is_vi"].mean() * 100), 1)
        if (per_user >= 3).any() else 0,
        "rating_distribution": {str(int(k)): int(v) for k, v in inter["rating"].round().value_counts().sort_index().items()},
        "items_missing_price_level_pct": round(float(items["price_level"].isna().mean() * 100), 1),
        "items_missing_opening_hours_pct": round(float(items["opening_hours"].isna().mean() * 100), 1),
        "serpapi_calls_used_per_phase": usage,
        "serpapi_searches_left": q_now,
    }


def main() -> None:
    cmd = (sys.argv[1] if len(sys.argv) > 1 else "").upper()
    if cmd == "QUOTA":
        print(quota())
    elif cmd == "A":
        phase_a()
    elif cmd == "B":
        phase_b()
    elif cmd == "C":
        phase_c(int(sys.argv[2]) if len(sys.argv) > 2 else None)
    elif cmd == "BUILD":
        build()
    else:
        print(__doc__)


if __name__ == "__main__":
    main()
