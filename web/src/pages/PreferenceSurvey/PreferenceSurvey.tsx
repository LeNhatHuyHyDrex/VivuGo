import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import instance from "../../utils/AxiosCustomize";
import { useSession } from "../../context/SessionContext";
import { fetchExploreCatalog, type ExploreCatalogItem, type ExploreCatalogType } from "../../services/exploreCatalogService";
import { flushInteractions, logInteraction, type InteractionEntityType } from "../../services/interactionLogger";
import styles from "./PreferenceSurvey.module.scss";

const STYLE_OPTIONS: { id: string; label: string }[] = [
  { id: "BEACH", label: "Biển & nắng" },
  { id: "FOOD", label: "Ẩm thực" },
  { id: "CULTURE", label: "Văn hoá" },
  { id: "NATURE", label: "Thiên nhiên" },
  { id: "ADVENTURE", label: "Khám phá mạo hiểm" },
  { id: "RELAX", label: "Thư giãn" },
  { id: "NIGHTLIFE", label: "Cuộc sống về đêm" },
  { id: "SHOPPING", label: "Mua sắm" },
];
const BUDGET_OPTIONS = [
  { id: "BUDGET", label: "Tiết kiệm" },
  { id: "MID", label: "Vừa phải" },
  { id: "LUXURY", label: "Thoải mái" },
];
const CITY_OPTIONS = [
  { id: "", label: "Cả ba thành phố" },
  { id: "Da Nang", label: "Đà Nẵng" },
  { id: "Hoi An", label: "Hội An" },
  { id: "Hue", label: "Huế" },
];
const ALL_CITIES = ["Da Nang", "Hoi An", "Hue"];
const TOTAL = 24;
const MIX: { type: ExploreCatalogType; count: number }[] = [
  { type: "PLACE", count: 12 },
  { type: "RESTAURANT", count: 8 },
  { type: "ACCOMMODATION", count: 4 },
];

function shuffle<T>(items: T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function toEntityType(item: ExploreCatalogItem): InteractionEntityType {
  return item.type === "food" ? "RESTAURANT" : item.type === "bed" ? "ACCOMMODATION" : "PLACE";
}

function categoryLabel(item: ExploreCatalogItem): string {
  if (item.type === "food") return "Nhà hàng / quán ăn";
  if (item.type === "bed") return "Lưu trú";
  return "Địa điểm tham quan";
}

function ratingSource(provenance?: string): string {
  if (!provenance) return "nguồn dữ liệu của VivuGo";
  if (/google/i.test(provenance)) return "Google Maps";
  if (/vivugo|user|community/i.test(provenance)) return "đánh giá trên VivuGo";
  return "nguồn dữ liệu bên ngoài";
}

async function loadSurveyItems(city: string): Promise<ExploreCatalogItem[]> {
  const cities = city ? [city] : ALL_CITIES;
  const pools = await Promise.all(
    MIX.map(async ({ type }) => {
      const pages = await Promise.all(
        cities.map((c) => fetchExploreCatalog({ type, city: c, limit: 40 }).catch(() => [] as ExploreCatalogItem[])),
      );
      const all = pages.flat();
      // Prefer items with a photo so the card is judgeable; fall back to the rest.
      const withImage = shuffle(all.filter((i) => i.imageUrl));
      const rest = shuffle(all.filter((i) => !i.imageUrl));
      return [...withImage, ...rest];
    }),
  );
  const picked: ExploreCatalogItem[] = [];
  const leftovers: ExploreCatalogItem[] = [];
  pools.forEach((pool, idx) => {
    picked.push(...pool.slice(0, MIX[idx].count));
    leftovers.push(...pool.slice(MIX[idx].count));
  });
  // Lodging may be scarce: top up from the other categories.
  const need = TOTAL - picked.length;
  if (need > 0) picked.push(...shuffle(leftovers).slice(0, need));
  const seen = new Set<string>();
  const unique = picked.filter((i) => {
    if (seen.has(i.id)) return false;
    seen.add(i.id);
    return true;
  });
  return shuffle(unique).slice(0, TOTAL);
}

const PreferenceSurvey: React.FC = () => {
  const { preferences, refresh } = useSession();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedStyles, setSelectedStyles] = useState<string[]>(() => preferences?.travelStyles ?? []);
  const [budget, setBudget] = useState<string | null>(() => preferences?.budgetLevel ?? null);
  const [city, setCity] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [items, setItems] = useState<ExploreCatalogItem[]>([]);
  const [loadingItems, setLoadingItems] = useState(false);
  const [itemsError, setItemsError] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [answered, setAnswered] = useState({ like: 0, dislike: 0, skip: 0 });

  useEffect(() => {
    document.title = "Khảo sát sở thích - VivuGo";
  }, []);

  const toggleStyle = (id: string) =>
    setSelectedStyles((cur) => (cur.includes(id) ? cur.filter((s) => s !== id) : [...cur, id]));

  const loadItems = useCallback(async (selectedCity: string) => {
    setLoadingItems(true);
    setItemsError(null);
    try {
      const list = await loadSurveyItems(selectedCity);
      if (list.length === 0) setItemsError("Chưa có địa điểm nào để khảo sát. Vui lòng thử lại sau.");
      setItems(list);
      setIndex(0);
      setAnswered({ like: 0, dislike: 0, skip: 0 });
    } catch {
      setItemsError("Không tải được danh sách địa điểm. Vui lòng thử lại.");
    } finally {
      setLoadingItems(false);
    }
  }, []);

  const saveAndContinue = async () => {
    setSaving(true);
    setSaveError(null);
    try {
      await instance.patch("/me/preferences", { travel_styles: selectedStyles, budget_level: budget });
      void refresh();
      setStep(2);
      void loadItems(city);
    } catch {
      setSaveError("Không lưu được sở thích. Bạn có thể thử lại hoặc bỏ qua bước này.");
    } finally {
      setSaving(false);
    }
  };

  const skipPreferences = () => {
    setStep(2);
    void loadItems(city);
  };

  const current = items[index];
  const answer = (choice: "like" | "dislike" | "skip") => {
    if (!current) return;
    if (choice !== "skip") {
      logInteraction({
        entityType: toEntityType(current),
        entityId: current.id,
        event: choice === "like" ? "survey_like" : "survey_dislike",
        surface: "survey",
        context: { city: current.city, position: index },
      });
    }
    setAnswered((a) => ({ ...a, [choice]: a[choice] + 1 }));
    if (index + 1 >= items.length) {
      setStep(3);
      void flushInteractions();
    } else {
      setIndex(index + 1);
    }
  };

  const progress = useMemo(() => (items.length ? Math.round((index / items.length) * 100) : 0), [index, items.length]);

  return (
    <main className={styles.page}>
      <div className={styles.container}>
        <header className={styles.header}>
          <h1>Khảo sát sở thích</h1>
          <p className={styles.privacy}>
            VivuGo dùng câu trả lời của bạn (sở thích, ngân sách và các địa điểm bạn quan tâm hoặc không) để gợi ý chính xác hơn
            và để đánh giá chất lượng gợi ý. Dữ liệu gắn với tài khoản của bạn; bạn có thể bỏ qua bất kỳ câu nào.
          </p>
        </header>

        {step === 1 && (
          <section className={styles.card} aria-labelledby="survey-step1">
            <h2 id="survey-step1">Bước 1 · Phong cách và ngân sách</h2>
            <p className={styles.hint}>Chọn các kiểu chuyến đi bạn thích (có thể chọn nhiều).</p>
            <div className={styles.chips}>
              {STYLE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`${styles.chip} ${selectedStyles.includes(opt.id) ? styles.chipOn : ""}`}
                  aria-pressed={selectedStyles.includes(opt.id)}
                  onClick={() => toggleStyle(opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <p className={styles.hint}>Mức chi tiêu mong muốn cho mỗi chuyến đi.</p>
            <div className={styles.chips}>
              {BUDGET_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`${styles.chip} ${budget === opt.id ? styles.chipOn : ""}`}
                  aria-pressed={budget === opt.id}
                  onClick={() => setBudget(budget === opt.id ? null : opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <p className={styles.hint}>Bạn muốn xem địa điểm ở đâu?</p>
            <div className={styles.chips}>
              {CITY_OPTIONS.map((opt) => (
                <button
                  key={opt.id || "all"}
                  type="button"
                  className={`${styles.chip} ${city === opt.id ? styles.chipOn : ""}`}
                  aria-pressed={city === opt.id}
                  onClick={() => setCity(opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            {saveError && <p className={styles.error} role="alert">{saveError}</p>}
            <div className={styles.actions}>
              <button type="button" className={styles.ghost} onClick={skipPreferences} disabled={saving}>Bỏ qua bước này</button>
              <button type="button" className={styles.primary} onClick={() => void saveAndContinue()} disabled={saving}>
                {saving ? "Đang lưu…" : "Lưu và tiếp tục"}
              </button>
            </div>
          </section>
        )}

        {step === 2 && (
          <section className={styles.card} aria-labelledby="survey-step2">
            <h2 id="survey-step2">Bước 2 · Bạn có quan tâm không?</h2>
            {loadingItems && <p className={styles.hint}>Đang chuẩn bị địa điểm…</p>}
            {itemsError && (
              <div>
                <p className={styles.error} role="alert">{itemsError}</p>
                <button type="button" className={styles.primary} onClick={() => void loadItems(city)}>Thử lại</button>
              </div>
            )}
            {!loadingItems && current && (
              <>
                <div className={styles.progressRow}>
                  <div className={styles.progress} role="progressbar" aria-valuemin={0} aria-valuemax={items.length} aria-valuenow={index}>
                    <div className={styles.progressFill} style={{ width: `${progress}%` }} />
                  </div>
                  <span>{index + 1} / {items.length}</span>
                </div>
                <article className={styles.item}>
                  <div className={styles.photo}>
                    {current.imageUrl ? <img src={current.imageUrl} alt={current.name} /> : <span>Chưa có ảnh</span>}
                  </div>
                  <div className={styles.itemBody}>
                    <h3>{current.name}</h3>
                    <p className={styles.meta}>{categoryLabel(current)} · {current.city || "Chưa rõ thành phố"}</p>
                    <p className={styles.meta}>
                      {current.rating !== null
                        ? `★ ${current.rating.toFixed(1)}${current.reviewCount ? ` (${current.reviewCount.toLocaleString("vi-VN")} đánh giá)` : ""} · theo ${ratingSource(current.ratingProvenance)}`
                        : "Chưa có đánh giá"}
                    </p>
                  </div>
                </article>
                <div className={styles.actions}>
                  <button type="button" className={styles.ghost} onClick={() => answer("dislike")}>Không quan tâm</button>
                  <button type="button" className={styles.ghost} onClick={() => answer("skip")}>Bỏ qua</button>
                  <button type="button" className={styles.primary} onClick={() => answer("like")}>Quan tâm</button>
                </div>
              </>
            )}
          </section>
        )}

        {step === 3 && (
          <section className={styles.card} aria-labelledby="survey-done">
            <h2 id="survey-done">Cảm ơn bạn!</h2>
            <p>Cảm ơn bạn — dữ liệu giúp VivuGo gợi ý chính xác hơn.</p>
            <p className={styles.hint}>
              Bạn đã chọn quan tâm {answered.like}, không quan tâm {answered.dislike}, bỏ qua {answered.skip} địa điểm.
            </p>
            <div className={styles.actions}>
              <Link to="/explore" className={styles.primary}>Khám phá ngay</Link>
              <Link to="/profile" className={styles.ghost}>Về hồ sơ</Link>
            </div>
          </section>
        )}
      </div>
    </main>
  );
};

export default PreferenceSurvey;
