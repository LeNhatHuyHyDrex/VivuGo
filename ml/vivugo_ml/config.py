"""Cấu hình dùng chung cho pipeline ML VivuGo (đường dẫn, vùng, nhóm loại)."""
from __future__ import annotations

import re
import unicodedata
from pathlib import Path

ML_DIR = Path(__file__).resolve().parents[1]
REPO_DIR = ML_DIR.parent
DATA_DIR = ML_DIR / "data"
RAW_DIR = DATA_DIR / "raw" / "serpapi"
PROCESSED_DIR = DATA_DIR / "processed"
REPORTS_DIR = ML_DIR / "reports"
ENV_ML = ML_DIR / ".env"                      # chứa SALT
ENV_BACKEND = REPO_DIR / "backend" / ".env.local"  # chứa SERPAPI_API_KEY (không bao giờ in ra)

SEED = 42
HL, GL = "vi", "vn"

# Hạn mức cứng theo pha (SPEC 3.1) và ngưỡng dừng quota
PHASE_CAPS = {"A": 30, "B": 50, "C": 140}
MIN_SEARCHES_LEFT = 20

# Vùng phục vụ: (lat_min, lat_max, lng_min, lng_max). Hình chữ nhật xấp xỉ.
CITY_BOXES = {
    # Đà Nẵng: gồm Sơn Trà, Ngũ Hành Sơn, Bà Nà (tây), Cù Lao Chàm thuộc Hội An
    "Da Nang": [(15.95, 16.22, 108.00, 108.35)],
    # Hội An + Cù Lao Chàm (đảo ở ngoài khơi)
    "Hoi An": [(15.80, 15.95, 108.25, 108.45), (15.85, 16.00, 108.45, 108.60)],
    # Huế (thành phố + vùng lân cận, lăng tẩm, Lăng Cô)
    "Hue": [(16.20, 16.58, 107.40, 107.75)],
}
CITY_LABELS = {"Da Nang": "Đà Nẵng", "Hoi An": "Hội An", "Hue": "Huế"}
CITY_ADDRESS_HINTS = {
    "Da Nang": ["da nang", "sơn trà", "son tra", "ngũ hành sơn", "ngu hanh son", "hải châu", "hai chau",
                "liên chiểu", "lien chieu", "thanh khê", "thanh khe", "cẩm lệ", "cam le", "hòa vang",
                "hoa vang", "bà nà", "ba na", "đà nẵng"],
    "Hoi An": ["hoi an", "hội an", "cù lao chàm", "cu lao cham", "cẩm châu", "cam chau", "cẩm thanh",
               "cam thanh", "điện bàn", "dien ban"],
    "Hue": ["hue", "huế", "thừa thiên", "thua thien", "phú vang", "phu vang", "hương thủy", "huong thuy",
            "hương trà", "huong tra", "lăng cô", "lang co", "phú lộc", "phu loc"],
}

# Tâm tìm kiếm cho pha A (ll = @lat,lng,zoom)
SEARCH_CENTERS = {
    "Da Nang": "@16.0544,108.2022,13z",
    "Hoi An": "@15.8801,108.3380,14z",
    "Hue": "@16.4637,107.5909,13z",
}

GROUPS = ["beach", "food", "cafe", "culture", "nature", "nightlife", "shopping", "stay", "attraction", "other"]

# style (hồ sơ khai báo) -> nhóm loại. Cùng bảng với backend.
STYLE_TO_GROUP = {
    "beach": ["beach"],
    "food": ["food", "cafe"],
    "culture": ["culture"],
    "nature": ["nature"],
    "adventure": ["nature", "attraction"],
    "relax": ["beach", "cafe", "nature"],
    "nightlife": ["nightlife"],
    "shopping": ["shopping"],
}

# Truy vấn pha A: (nhóm gợi ý, chuỗi truy vấn). Mỗi truy vấn x thành phố = 1 lượt.
PHASE_A_QUERIES = [
    ("beach", "bãi biển"),
    ("food", "quán ăn địa phương"),
    ("cafe", "quán cà phê"),
    ("culture", "di tích văn hóa"),
    ("nature", "thiên nhiên danh lam thắng cảnh"),
    ("shopping", "chợ"),
    ("nightlife", "bar quán nhậu"),
    ("attraction", "khu vui chơi giải trí"),
]
# Truy vấn bổ sung (đặc thù vùng) để phủ Sơn Trà, Ngũ Hành Sơn, Bà Nà, Cù Lao Chàm
PHASE_A_EXTRA = [
    ("Da Nang", "nature", "Sơn Trà"),
    ("Da Nang", "nature", "Ngũ Hành Sơn"),
    ("Da Nang", "attraction", "Bà Nà Hills"),
    ("Hoi An", "beach", "Cù Lao Chàm"),
    ("Hue", "food", "ẩm thực Huế"),
    ("Hoi An", "food", "ẩm thực Hội An"),
]

# Từ khoá (đã bỏ dấu, chữ thường) -> nhóm. Thứ tự = ưu tiên (đặc thù trước).
_KEYWORDS: list[tuple[str, list[str]]] = [
    ("stay", ["hotel", "khach san", "resort", "hostel", "homestay", "guest house", "guesthouse", "lodging",
              "nha nghi", "villa", "apartment", "can ho", "motel", "inn", "boutique hotel"]),
    ("nightlife", ["bar", "pub", "night club", "nightclub", "karaoke", "beer", "quan nhau", "cocktail",
                   "lounge", "quan bia", "nha hang bia", "disco", "club"]),
    ("cafe", ["cafe", "coffee", "ca phe", "tea house", "quan tra", "tra sua", "bubble tea", "bakery",
              "tiem banh", "dessert", "ice cream", "kem", "juice", "sinh to", "roaster"]),
    ("beach", ["beach", "bai bien", "bien ", "coast", "bai tam", "island", "cu lao"]),
    ("shopping", ["market", "cua hang", "cho noi", "shopping", "mall", "trung tam thuong mai", "supermarket", "store",
                  "souvenir", "qua luu niem", "boutique", "tailor", "tiem may", "lantern", "den long", "ao dai",
                  "gift", "craft"]),
    ("culture", ["museum", "bao tang", "temple", "chua", "pagoda", "church", "nha tho", "historical",
                 "di tich", "heritage", "di san", "ancient", "pho co", "citadel", "hoang thanh", "lang tam",
                 "tomb", "mausoleum", "cultural", "van hoa", "monument", "landmark", "bridge",
                 "communal house", "dien", "palace", "gallery", "art", "theater", "theatre", "lich su", "moc lich su",
                 "tam linh", "thanh duong", "co do", "kien truc"]),
    ("nature", ["park", "cong vien", "mountain", "nui", "waterfall", "thac", "forest", "rung", "nature",
                "garden", "vuon", "lake", "river", "hiking", "trail", "cave",
                "national park", "vuon quoc gia", "peninsula", "ban dao", "scenic", "thang canh", "view", "ngam canh",
                "viewpoint", "hot spring", "suoi", "natural"]),
    ("food", ["restaurant", "nha hang", "quan an", "food", "eatery", "diner", "noodle", "pho", "bun ",
              "banh", "com ", "seafood", "hai san", "bbq", "nuong", "vietnamese", "street food", "an vat",
              "buffet", "hot pot", "lau ", "grill", "pizza", "steak", "sushi", "mi quang", "cao lau",
              "snack", "takeaway", "kitchen", "bistro", "canteen"]),
    ("attraction", ["amusement", "theme park", "khu vui choi", "zoo", "aquarium", "tourist attraction",
                    "diem tham quan", "diem du lich", "water park", "cong vien giai tri", "cable car",
                    "cap treo", "spa", "massage", "tour", "cooking class", "workshop", "show",
                    "entertainment", "giai tri", "cinema", "rap chieu phim", "golf", "adventure", "thu hut khach du lich",
                    "vui choi", "san choi", "dai ly du lich", "cong vien giai tri", "playground"]),
]


# attraction (giải trí/vui chơi) phải xét trước nature vì "công viên giải trí" chứa "công viên"
_order = [g for g, _ in _KEYWORDS]
_KEYWORDS.insert(_order.index("nature"), _KEYWORDS.pop(_order.index("attraction")))


def strip_accents(text: str) -> str:
    text = unicodedata.normalize("NFD", text or "")
    text = "".join(c for c in text if unicodedata.category(c) != "Mn")
    return text.replace("đ", "d").replace("Đ", "D").lower()


def _kw_re(words):
    return re.compile(r"(?<![a-z0-9])(?:" + "|".join(re.escape(w.strip()) for w in words) + r")(?![a-z0-9])")


_KW_RE = [(g, _kw_re(w)) for g, w in _KEYWORDS]


# Từ đơn mơ hồ chỉ khớp khi là cả type (vd. type = "Chợ", "Hồ", "Cầu")
_EXACT = {"cho": "shopping", "hang": "nature", "ho": "nature", "song": "nature", "dao": "beach", "dinh": "culture",
          "nui": "nature", "cau": "culture", "bien": "beach"}


def _group_of_text(text: str, groups: tuple | None = None) -> str | None:
    for g, rx in _KW_RE:
        if groups and g not in groups:
            continue
        if rx.search(text):
            return g
    return None


def map_group(types: list[str] | None, name: str = "", hint: str | None = None) -> str:
    """Ánh xạ danh sách type/category của Google (Việt + Anh) sang 1 trong 10 nhóm.
    Type đầu tiên (chính) khớp được thì thắng; không có -> tên (chỉ nhóm rõ nghĩa) -> gợi ý truy vấn."""
    for t in types or []:
        if not isinstance(t, str):
            continue
        st = strip_accents(t).strip()
        g = _EXACT.get(st) or _group_of_text(st)
        if g:
            return g
    g = _group_of_text(strip_accents(name), ("stay", "nightlife", "cafe", "food", "beach"))
    if g:
        return g
    return hint if hint in GROUPS else "other"


def item_type(group: str) -> str:
    return {"food": "RESTAURANT", "cafe": "RESTAURANT", "nightlife": "RESTAURANT", "stay": "ACCOMMODATION"}.get(
        group, "PLACE")


def city_of(lat: float | None, lng: float | None, address: str | None = None) -> str | None:
    """Trả mã thành phố nếu nằm trong vùng phục vụ (gps ưu tiên, sau đó khớp text địa chỉ)."""
    if lat is not None and lng is not None:
        for city, boxes in CITY_BOXES.items():
            for (a, b, c, d) in boxes:
                if a <= lat <= b and c <= lng <= d:
                    return city
        return None
    addr = strip_accents(address or "")
    if addr:
        for city, hints in CITY_ADDRESS_HINTS.items():
            if any(strip_accents(h) in addr for h in hints):
                return city
    return None


_VI_RE = re.compile(r"[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]", re.I)


def is_vietnamese(text: str | None) -> int:
    return int(bool(text and _VI_RE.search(text)))
