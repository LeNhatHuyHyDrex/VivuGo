# -*- coding: utf-8 -*-
"""Vẽ lại các biểu đồ đánh giá mô hình cho báo cáo (chữ lớn, nhãn tiếng Việt).

Nguồn số liệu: ml/reports/metrics.json, ml/reports/data_summary.json,
backend/src/personalization/models/ranker-v1.json và realtest/stats.json (kiểm thử thực tế).
"""
import json
import sys
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402

ROOT = Path(__file__).resolve().parents[4]
OUT = Path(__file__).resolve().parent.parent / "png"
REAL = Path(sys.argv[1]) if len(sys.argv) > 1 else None

plt.rcParams.update({"font.family": "Arial", "font.size": 16, "axes.titlesize": 17, "axes.labelsize": 16,
                     "xtick.labelsize": 15, "ytick.labelsize": 15, "legend.fontsize": 14,
                     "axes.spines.top": False, "axes.spines.right": False, "figure.dpi": 100})
M = json.loads((ROOT / "ml/reports/metrics.json").read_text(encoding="utf-8"))
MODEL = json.loads((ROOT / "backend/src/personalization/models/ranker-v1.json").read_text(encoding="utf-8"))
DS = MODEL["data_summary"]
COL = {"Random": "#9E9E9E", "Popularity": "#F9A825", "ItemKNN": "#8D6E63", "LR": "#1565C0", "RF": "#2E7D32", "HGB": "#7B1FA2"}
NAME = {"Random": "Ngẫu nhiên", "Popularity": "Phổ biến", "ItemKNN": "ItemKNN", "LR": "Logistic Regression", "RF": "Random Forest", "HGB": "Gradient Boosting"}


def tier(name):
    return M["tiers"][name]["all"]["models"]


def save(fig, name):
    fig.tight_layout()
    fig.savefig(OUT / f"{name}.png", dpi=220, facecolor="white")
    plt.close(fig)
    print("saved", name)


# 1. Phân bố dữ liệu
fig, ax = plt.subplots(1, 3, figsize=(11, 4.4), gridspec_kw={"width_ratios": [1.3, 2.2, 1.5]})
city = DS["items_by_city"]
ax[0].bar(["Đà Nẵng", "Huế", "Hội An"], [city["Da Nang"], city["Hue"], city["Hoi An"]], color="#1565C0")
ax[0].set_title("Theo thành phố")
ax[0].tick_params(axis="x", rotation=30)
grp_vi = {"food": "Ăn uống", "attraction": "Vui chơi", "cafe": "Cà phê", "shopping": "Mua sắm", "other": "Khác", "culture": "Văn hóa",
          "nightlife": "Về đêm", "stay": "Lưu trú", "beach": "Biển", "nature": "Thiên nhiên"}
g = DS["items_by_group"]
ax[1].bar([grp_vi[k] for k in g], list(g.values()), color="#2E7D32")
ax[1].set_title("Địa điểm theo nhóm")
ax[1].tick_params(axis="x", rotation=55)
stars = [27, 12, 40, 141, 771]
ax[2].bar(["1 sao", "2", "3", "4", "5 sao"], stars, color="#F9A825")
ax[2].set_title("Số sao của 991 đánh giá")
for a in ax:
    a.grid(axis="y", alpha=0.3)
save(fig, "20-chart-du-lieu")

# 2. Hệ số LR
feat_vi = {"u_hist_n": "Số tương tác trước đó", "i_rating_bayes": "Điểm đánh giá (Bayes)", "i_log_reviews": "log số lượt đánh giá",
           "x_style_match": "Độ hợp sở thích (cosine)", "x_cooc": "Tín hiệu cộng tác", "x_same_city_as_hist": "Cùng thành phố với lịch sử",
           "i_type_PLACE": "Loại: địa điểm", "i_type_RESTAURANT": "Loại: nhà hàng"}
pairs = list(zip(MODEL["feature_order"], MODEL["coef"]))
pairs = sorted([p for p in pairs if abs(p[1]) > 1e-9], key=lambda p: abs(p[1]), reverse=True)[:16][::-1]


def label(f):
    if f in feat_vi:
        return feat_vi[f]
    if f.startswith("i_group_"):
        return "Nhóm: " + grp_vi.get(f[8:], f[8:])
    if f.startswith("u_style_"):
        return "Hồ sơ: " + grp_vi.get(f[8:], f[8:])
    return f


fig, ax = plt.subplots(figsize=(10, 7.2))
ax.barh([label(f) for f, _ in pairs], [c for _, c in pairs], color=["#2E7D32" if c > 0 else "#C62828" for _, c in pairs])
ax.axvline(0, color="#333", lw=1)
ax.set_xlabel("Hệ số trên đặc trưng đã chuẩn hóa (ranker-v1, C = %g)" % MODEL["selected_C"])
ax.grid(axis="x", alpha=0.3)
save(fig, "21-chart-he-so-lr")

# 3. So sánh NDCG@10 ba giao thức
fig, ax = plt.subplots(figsize=(11, 5.2))
models = ["Random", "Popularity", "ItemKNN", "LR", "RF", "HGB"]
tiers = [("Tier_A", "Tầng A (mọi người dùng)"), ("Tier_B", "Tầng B (cá nhân hóa)"), ("Leave_items_out", "Địa điểm chưa thấy")]
width = 0.13
for i, m in enumerate(models):
    xs, ys, lo, hi = [], [], [], []
    for j, (t, _) in enumerate(tiers):
        d = tier(t).get(m)
        if not d:
            continue
        v = d["uniform"]["NDCG@10"]
        xs.append(j + (i - 2.5) * width); ys.append(v["value"]); lo.append(v["value"] - v["ci95"][0]); hi.append(v["ci95"][1] - v["value"])
    ax.bar(xs, ys, width, yerr=[lo, hi], capsize=3, color=COL[m], label=NAME[m])
ax.set_xticks(range(3)); ax.set_xticklabels([t[1] for t in tiers])
ax.set_ylabel("NDCG@10 (CI 95%)"); ax.set_ylim(0, 1.0); ax.grid(axis="y", alpha=0.3)
ax.legend(ncol=3, loc="upper right", frameon=False)
save(fig, "22-chart-ndcg-so-sanh")

# 4. NDCG@K tầng A
fig, ax = plt.subplots(figsize=(10, 6.4))
for m in models:
    c = tier("Tier_A")[m]["uniform"]["ndcg_curve"]
    ks = sorted(int(k) for k in c)
    ax.plot(ks, [c[str(k)] for k in ks], marker="o", lw=2.4, color=COL[m], label=NAME[m])
ax.set_xlabel("K"); ax.set_ylabel("NDCG@K"); ax.set_xticks([1, 3, 5, 10, 15, 20]); ax.grid(alpha=0.3)
ax.legend(ncol=3, frameon=False, loc="upper center", bbox_to_anchor=(0.5, -0.16))
save(fig, "23-chart-ndcg-k")

# 5. ROC tầng A
fig, ax = plt.subplots(figsize=(8.4, 7))
for m in ["Random", "Popularity", "LR", "RF", "HGB"]:
    d = tier("Tier_A")[m]["classification"]
    ax.plot(d["curves"]["roc_fpr"], d["curves"]["roc_tpr"], lw=2.4, color=COL[m],
            label=f"{NAME[m]} (AUC = {d['ROC_AUC']['value']:.3f})")
ax.plot([0, 1], [0, 1], ls="--", color="#999")
ax.set_xlabel("Tỉ lệ dương tính giả (FPR)"); ax.set_ylabel("Tỉ lệ dương tính thật (TPR)")
ax.legend(loc="lower right", frameon=False); ax.grid(alpha=0.3)
save(fig, "24-chart-roc")

# 6. Ablation tầng B
fig, ax = plt.subplots(figsize=(10, 4.8))
ab = [("LR", "LR đầy đủ"), ("LR_without_cooc", "Bỏ tín hiệu cộng tác"), ("LR_without_profile", "Bỏ hồ sơ người dùng"),
      ("LR_popularity_only", "Chỉ đặc trưng phổ biến"), ("Popularity", "Baseline phổ biến")]
vals = [tier("Tier_B")[k]["uniform"]["NDCG@10"] for k, _ in ab]
ax.barh([n for _, n in ab][::-1], [v["value"] for v in vals][::-1],
        xerr=[[v["value"] - v["ci95"][0] for v in vals][::-1], [v["ci95"][1] - v["value"] for v in vals][::-1]],
        capsize=4, color=["#F9A825", "#90A4AE", "#90A4AE", "#90A4AE", "#1565C0"])
for i, v in enumerate([v["value"] for v in vals][::-1]):
    ax.text(0.01, i, f"{v:.3f}", va="center", ha="left", color="white", fontsize=15, fontweight="bold")
ax.set_xlabel("NDCG@10 tầng B (25 người, CI 95%)"); ax.grid(axis="x", alpha=0.3)
save(fig, "25-chart-ablation")

# 7. Kiểm thử thực tế: thứ hạng trung bình nhóm ưa thích
if REAL and REAL.exists():
    st = json.loads(REAL.read_text(encoding="utf-8"))
    fig, ax = plt.subplots(figsize=(10, 4.8))
    prof = [("culture", "Thích văn hóa"), ("beach", "Thích biển"), ("food", "Thích ăn uống, cà phê")]
    modes = [("guest", "Khách chưa có hồ sơ", "#9E9E9E"), ("declared", "Có sở thích khai báo", "#64B5F6"),
             ("declaredPlusHistory", "Khai báo + 2 lượt yêu thích", "#1565C0")]
    for j, (mk, ml, c) in enumerate(modes):
        ys = [st[p][mk]["meanRank"] for p, _ in prof]
        xs = [i + (j - 1) * 0.26 for i in range(len(prof))]
        ax.bar(xs, ys, 0.26, color=c, label=ml)
        for x, y in zip(xs, ys):
            ax.text(x, y + 0.6, f"{y:g}", ha="center", fontsize=14)
    ax.set_xticks(range(len(prof))); ax.set_xticklabels([p[1] for p in prof])
    ax.set_ylabel("Thứ hạng TB của nhóm ưa thích\n(càng thấp càng tốt, 60 ứng viên)")
    ax.legend(frameon=False, loc="upper left"); ax.grid(axis="y", alpha=0.3)
    save(fig, "26-chart-test-thuc-te")
