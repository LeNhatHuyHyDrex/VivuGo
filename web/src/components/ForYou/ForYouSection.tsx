import { useCallback, useEffect, useId, useState } from "react";
import { useSelector } from "react-redux";
import { Link } from "react-router-dom";
import type { RootState } from "../../redux/store";
import instance from "../../utils/AxiosCustomize";
import { logInteraction, type InteractionEntityType } from "../../services/interactionLogger";
import { mapCatalogItem, reasonLabel, sourceDisplayLabel, type ExploreCatalogItem } from "../../services/exploreCatalogService";
import styles from "./ForYouSection.module.scss";

const cities = [["Da Nang", "Đà Nẵng"], ["Hoi An", "Hội An"], ["Hue", "Huế"]];
const entity = (item: ExploreCatalogItem): InteractionEntityType => item.type === "bed" ? "ACCOMMODATION" : item.type === "food" ? "RESTAURANT" : "PLACE";
export default function ForYouSection() {
  const groupId = useId();
  const signedIn = useSelector((state: RootState) => state.user.isAuthenticated);
  const [city, setCity] = useState("Da Nang");
  const [rain, setRain] = useState(false);
  const [items, setItems] = useState<ExploreCatalogItem[]>([]);
  const [meta, setMeta] = useState<{ personalized: boolean; modelVersion: string | null; requestId: string | null }>({ personalized: false, modelVersion: null, requestId: null });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const load = useCallback(async (signal: AbortSignal) => {
    void signedIn; void retry;
    setLoading(true); setError(false); setItems([]);
    try {
      const response = await instance.get("/recommendations", { params: { city, limit: 12, weather: rain ? "rain" : "auto" }, signal });
      const data = (response.data.data as Parameters<typeof mapCatalogItem>[0][]).map(mapCatalogItem).filter((item): item is ExploreCatalogItem => item !== null);
      if (signal.aborted) return;
      setItems(data); setMeta(response.data.meta);
    } catch { if (!signal.aborted) setError(true); } finally { if (!signal.aborted) setLoading(false); }
  }, [city, rain, signedIn, retry]);
  useEffect(() => { const controller = new AbortController(); const timer = window.setTimeout(() => void load(controller.signal), 0); return () => { window.clearTimeout(timer); controller.abort(); }; }, [load]);
  useEffect(() => {
    if (loading || error || typeof IntersectionObserver === "undefined") return;
    const timers = new Map<Element, number>();
    const observer = new IntersectionObserver(entries => entries.forEach(entry => {
      const previous = timers.get(entry.target);
      if (previous) window.clearTimeout(previous);
      if (!entry.isIntersecting || entry.intersectionRatio < 0.5) return;
      const index = Number((entry.target as HTMLElement).dataset.position);
      const item = items[index];
      if (!item) return;
      timers.set(entry.target, window.setTimeout(() => {
        logInteraction({ entityType: entity(item), entityId: item.id, event: "impression", surface: "for_you", context: { city, position: index, rec_request_id: meta.requestId }, modelVersion: item.personalization?.modelVersion ?? meta.modelVersion ?? undefined }, { dedupeKey: `for_you|${meta.requestId}|${item.id}` });
        observer.unobserve(entry.target);
      }, 1000));
    }), { threshold: [0, 0.5] });
    document.querySelectorAll(`[data-recommendation-group="${groupId}"]`).forEach(node => observer.observe(node));
    return () => { observer.disconnect(); timers.forEach(timer => window.clearTimeout(timer)); };
  }, [items, meta, city, loading, error, groupId]);
  return <section className={styles.section} aria-label="Dành cho bạn">
    <div className={styles.header}><div><h2>Dành cho bạn</h2><p>{signedIn && meta.personalized ? "Gợi ý dựa trên sở thích và hoạt động của bạn" : <>Gợi ý nổi bật — đăng nhập và <Link to="/khao-sat-so-thich">làm khảo sát</Link> để cá nhân hoá</>}</p></div><details><summary>Vì sao?</summary><p>Mô hình do VivuGo tự huấn luyện xếp hạng địa điểm.<br />Phiên bản: {meta.modelVersion ?? "Chưa có"}</p></details></div>
    <div className={styles.controls}>{cities.map(([value, label]) => <button key={value} type="button" aria-pressed={city === value} onClick={() => setCity(value)}>{label}</button>)}<button type="button" aria-pressed={rain} onClick={() => setRain(!rain)}>☂ Trời mưa</button></div>
    {loading ? <div className={styles.row} aria-label="Đang tải gợi ý">{[1, 2, 3].map(n => <div key={n} className={styles.skeleton} />)}</div> : error ? <p>Không tải được gợi ý. <button type="button" onClick={() => setRetry(n => n + 1)}>Thử lại</button></p> : items.length === 0 ? <p>Chưa có gợi ý phù hợp tại khu vực này.</p> : <div className={styles.row}>{items.map((item, position) => <article className={styles.card} key={item.id} data-recommendation-group={groupId} data-position={position}>
      <Link to={`/catalog/${encodeURIComponent(item.slug)}`} className={styles.link}>{item.imageUrl ? <img src={item.imageUrl} alt="" onError={e => { e.currentTarget.style.display = "none"; }} /> : <div className={styles.placeholder}>Chưa có ảnh</div>}<div className={styles.body}><span>{item.type === "bed" ? "Lưu trú" : item.type === "food" ? "Ẩm thực" : "Địa điểm"}</span><h3>{item.name}</h3><p>{item.rating !== null ? `★ ${item.rating}${sourceDisplayLabel(item.ratingProvenance) ? ` · ${sourceDisplayLabel(item.ratingProvenance)}` : ""}` : "Chưa có đánh giá"}</p>{item.personalization?.matchPercent != null && <strong>Phù hợp {item.personalization.matchPercent}%</strong>}<div>{item.personalization?.reasons?.slice(0, 2).map((reason, i) => <small key={i}>{reasonLabel(reason)}</small>)}</div></div></Link>
      <button className={styles.dismiss} type="button" aria-label={`Không quan tâm ${item.name}`} onClick={() => { logInteraction({ entityType: entity(item), entityId: item.id, event: "dismiss", surface: "for_you", context: { city, rec_request_id: meta.requestId }, modelVersion: item.personalization?.modelVersion ?? meta.modelVersion ?? undefined }); setItems(current => current.filter(x => x.id !== item.id)); }}>× Không quan tâm</button>
    </article>)}</div>}
  </section>;
}
