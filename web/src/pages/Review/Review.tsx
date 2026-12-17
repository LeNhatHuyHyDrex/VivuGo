import { SAMPLE_AUTHOR } from "../../services/communityService";
import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Airplane, Bed, ChatsCircle, MapPin, Sparkle, Star, UsersThree } from "@phosphor-icons/react";
import styles from "./Community.module.scss";
import { useViewer } from "./hooks/useViewer";
import TripsTab from "./tabs/TripsTab";
import StaysTab from "./tabs/StaysTab";
import SiteTab from "./tabs/SiteTab";
import {
  fetchFeed,
  fetchRecentStayReviews,
  fetchSiteFeedback,
  type CommunityEntry,
} from "../../services/communityService";
import type { GlobePin } from "./component/CommunityGlobe";

const CommunityGlobe = lazy(() => import("./component/CommunityGlobe"));

type TabId = "trips" | "stays" | "site";

/** WebGL can be unavailable (old GPU, privacy mode): the hero must still render. */
class GlobeBoundary extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

interface Stats {
  trips: number;
  stayCount: number;
  siteAvg: number;
  siteCount: number;
}

const pinsFrom = (feed: CommunityEntry[]): GlobePin[] => {
  const seen = new Map<string, GlobePin>();
  for (const entry of feed) {
    for (const item of entry.trip.items) {
      const lat = Number(item.latitude);
      const lng = Number(item.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) continue;
      // One pin per ~10 km cell keeps the globe readable.
      const key = `${lat.toFixed(1)},${lng.toFixed(1)}`;
      if (!seen.has(key)) seen.set(key, { lat, lng });
    }
  }
  return [...seen.values()].slice(0, 24);
};

/**
 * Community hub. Reading is public; every write asks the visitor to sign in first.
 *  - trips: shared itineraries (moderated), like / rate / comment / copy
 *  - stays: reviews from guests with a completed booking only
 *  - site:  one editable website review per user
 */
const Review: React.FC = () => {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { viewer, ready } = useViewer();
  const [stats, setStats] = useState<Stats | null>(null);
  const [pins, setPins] = useState<GlobePin[]>([]);
  const requested = params.get("tab");
  const tab: TabId = requested === "stays" || requested === "site" ? requested : "trips";
  const viewerId = viewer?.id ?? null;

  const viewerKey = viewer?.id;
  const loadStats = useCallback(async () => {
    const [feed, stays, site] = await Promise.allSettled([fetchFeed(viewerKey), fetchRecentStayReviews(1), fetchSiteFeedback(1)]);
    const entries = feed.status === "fulfilled" ? feed.value : [];
    setPins(pinsFrom(entries));
    setStats({
      trips: entries.filter((entry) => entry.authorName !== SAMPLE_AUTHOR).length,
      stayCount: stays.status === "fulfilled" ? stays.value.summary.count : 0,
      siteAvg: site.status === "fulfilled" ? site.value.summary.avg : 0,
      siteCount: site.status === "fulfilled" ? site.value.summary.count : 0,
    });
  }, [viewerKey]);

  useEffect(() => {
    if (ready) void loadStats();
  }, [ready, loadStats]);

  const tabs = useMemo(
    () => [
      { id: "trips" as const, label: "Chuyến đi cộng đồng", icon: <Airplane size={18} weight="bold" />, count: stats?.trips },
      { id: "stays" as const, label: "Đánh giá chỗ ở", icon: <Bed size={18} weight="bold" />, count: stats?.stayCount },
      { id: "site" as const, label: "Đánh giá VivuGo", icon: <ChatsCircle size={18} weight="bold" />, count: stats?.siteCount },
    ],
    [stats],
  );

  const needLogin = () => navigate("/auth", { state: { from: `/review?tab=${tab}` } });
  const props = { viewerId, needLogin, onChanged: loadStats };

  return (
    <main className={styles.page}>
      <section className={styles.hero}>
        <div className={`${styles.container} ${styles.heroGrid}`}>
          <div className={styles.heroCard}>
            <span className={styles.eyebrow}>
              <UsersThree size={16} weight="fill" /> Cộng đồng VivuGo
            </span>
            <h1 className={styles.heroTitle}>
              Hành trình thật, <span>đánh giá thật</span>
            </h1>
            <p className={styles.heroText}>
              Xem lịch trình người khác đã đi, sao chép về làm của riêng bạn, và đọc đánh giá từ những vị khách đã thật sự lưu trú.
            </p>
            <div className={styles.heroStats}>
              <div className={styles.stat}>
                <strong>{stats ? stats.trips : "—"}</strong>
                <span>Chuyến đi chia sẻ</span>
              </div>
              <div className={styles.stat}>
                <strong>{stats ? stats.stayCount : "—"}</strong>
                <span>Đánh giá lưu trú</span>
              </div>
              <div className={styles.stat}>
                <strong>{stats && stats.siteCount > 0 ? `${stats.siteAvg.toFixed(1)}/5` : "—"}</strong>
                <span>Điểm VivuGo</span>
              </div>
            </div>
          </div>

          <div className={styles.globeWrap}>
            <GlobeBoundary>
              <Suspense fallback={null}>
                <CommunityGlobe pins={pins} className={styles.globeCanvas} />
              </Suspense>
            </GlobeBoundary>
            <div className={`${styles.floatChip} ${styles.chipA}`}>
              <span className={styles.chipIcon}><MapPin size={18} weight="fill" /></span>
              <div>
                {pins.length > 0 ? `${pins.length} điểm đến` : "Điểm đến"}
                <small>từ chuyến đi được chia sẻ</small>
              </div>
            </div>
            <div className={`${styles.floatChip} ${styles.chipB}`}>
              <span className={styles.chipIcon}>{stats && stats.siteCount > 0 ? <Star size={18} weight="fill" /> : <Sparkle size={18} weight="fill" />}</span>
              <div>
                {stats && stats.siteCount > 0 ? `${stats.siteAvg.toFixed(1)} / 5 sao` : "Chưa có đánh giá"}
                <small>{stats ? `${stats.siteCount} người đánh giá VivuGo` : "Đang tải"}</small>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className={styles.container}>
        <nav className={styles.tabs} role="tablist" aria-label="Cộng đồng">
          {tabs.map((item) => (
            <button
              key={item.id}
              role="tab"
              aria-selected={tab === item.id}
              className={`${styles.tab} ${tab === item.id ? styles.active : ""}`}
              onClick={() => setParams({ tab: item.id }, { replace: true })}
            >
              {item.icon}
              {item.label}
              {item.count !== undefined && <span className={styles.count}>{item.count}</span>}
            </button>
          ))}
        </nav>

        <div className={styles.section}>
          {/* Wait for the auth state so like flags and "mine" lists load once, with the right viewer. */}
          {!ready ? (
            <div className={styles.grid}>
              {[0, 1, 2].map((i) => <div key={i} className={styles.skeleton} />)}
            </div>
          ) : (
            <>
              {tab === "trips" && <TripsTab {...props} />}
              {tab === "stays" && <StaysTab {...props} />}
              {tab === "site" && <SiteTab {...props} />}
            </>
          )}
        </div>
      </div>
    </main>
  );
};

export default Review;
