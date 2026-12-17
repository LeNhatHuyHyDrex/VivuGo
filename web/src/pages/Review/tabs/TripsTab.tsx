import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import {
  ArrowRight,
  CalendarBlank,
  ChatCircle,
  CopySimple,
  Eye,
  Flag,
  Heart,
  ImageSquare,
  MapPin,
  PaperPlaneRight,
  ShareNetwork,
  Star,
  UsersThree,
  Wallet,
  X,
} from "@phosphor-icons/react";
import styles from "../Community.module.scss";
import {
  addComment,
  fetchComments,
  fetchFeed,
  rateTrip,
  reportTrip,
  toggleLike,
  useSharedTrip,
  type CommunityComment,
  type CommunityEntry,
} from "../../../services/communityService";
import { SAMPLE_AUTHOR } from "../../../services/communityService";
import { getUserTrips, publishItinerary, type SavedTrip } from "../../../services/itineraryService";
import { formatVnd, totalTripCost, tripToState } from "../../ItineraryDetail/itineraryModel";
import { Avatar, SafeImg, failToast, formatDate, timeAgo, type TabProps } from "./shared";
import StatusState from "../../../components/Ui/StatusState/StatusState";

type Item = SavedTrip["items"][number];

const KIND_LABEL: Record<string, string> = {
  PLACE: "Tham quan",
  RESTAURANT: "Ăn uống",
  ACCOMMODATION: "Lưu trú",
  ACTIVITY: "Hoạt động",
  NOTE: "Ghi chú",
};

const coverOf = (trip: SavedTrip): string | undefined =>
  trip.items.find((item: Item) => item.kind === "PLACE" && item.imageUrl)?.imageUrl ??
  trip.items.find((item: Item) => typeof item.imageUrl === "string" && item.imageUrl)?.imageUrl;

const costOf = (trip: SavedTrip): number => {
  try {
    return totalTripCost(tripToState(trip));
  } catch {
    return 0;
  }
};

/** Items grouped by date (lodging first in its day), with the optional day theme. */
const daysOf = (trip: SavedTrip): Array<{ date: string; theme?: string; items: Item[] }> => {
  const themes = new Map<string, string | undefined>(
    ((trip as unknown as { days?: Array<{ date: string; title?: string }> }).days ?? []).map((d) => [d.date, d.title]),
  );
  const map = new Map<string, Item[]>();
  for (const item of trip.items as Item[]) {
    const key = item.date || "";
    map.set(key, [...(map.get(key) ?? []), item]);
  }
  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, items]) => ({
      date,
      theme: themes.get(date),
      items: [...items].sort((a, b) => (a.startTime ?? "99").localeCompare(b.startTime ?? "99")),
    }));
};

const MODERATION: Record<string, { text: string; tone: "ok" | "wait" | "bad" }> = {
  PENDING: { text: "Chờ duyệt", tone: "wait" },
  APPROVED: { text: "Đang hiển thị", tone: "ok" },
  REJECTED: { text: "Bị từ chối", tone: "bad" },
  HIDDEN: { text: "Bị ẩn", tone: "bad" },
};

const TripsTab: React.FC<TabProps> = ({ viewerId, needLogin, onChanged }) => {
  const navigate = useNavigate();
  const [feed, setFeed] = useState<CommunityEntry[] | null>(null);
  const [mine, setMine] = useState<SavedTrip[]>([]);
  const [mineError, setMineError] = useState("");
  const [error, setError] = useState("");
  const [openId, setOpenId] = useState<string | null>(() => new URLSearchParams(window.location.search).get("trip"));
  const [sharing, setSharing] = useState<string | null>(null);
  const [liking, setLiking] = useState<Set<string>>(new Set());

  const load = useCallback(async (fresh = false) => {
    try {
      setFeed(await fetchFeed(viewerId ?? undefined, { fresh }));
      setError("");
    } catch {
      setFeed([]);
      setError("Không tải được các chuyến đi cộng đồng. Hãy thử lại sau.");
    }
    if (viewerId) {
      try {
        setMine((await getUserTrips()).filter((trip) => trip.status !== "ARCHIVED" && trip.items.length > 0));
        setMineError("");
      } catch {
        setMine([]);
        setMineError("Không tải được danh sách chuyến đi đã lưu của bạn. Hãy thử lại.");
      }
    } else {
      setMine([]);
      setMineError("");
    }
  }, [viewerId]);

  useEffect(() => {
    void load();
  }, [load]);

  const open = feed?.find((entry) => entry.trip.id === openId) ?? null;
  const shared = feed?.filter((entry) => entry.authorName !== SAMPLE_AUTHOR) ?? null;

  const replaceEntry = (entry: CommunityEntry) =>
    setFeed((current) => current?.map((e) => (e.trip.id === entry.trip.id ? { ...e, ...entry } : e)) ?? current);

  /** Optimistic toggle with a per-trip lock, so double clicks never race. */
  const like = async (entry: CommunityEntry) => {
    if (!viewerId) return needLogin();
    const id = entry.trip.id;
    if (liking.has(id)) return;
    setLiking((s) => new Set(s).add(id));
    replaceEntry({ ...entry, viewerLiked: !entry.viewerLiked, likeCount: entry.likeCount + (entry.viewerLiked ? -1 : 1) });
    try {
      replaceEntry(await toggleLike(id));
    } catch (e) {
      replaceEntry(entry);
      failToast(e, "Không thả tim được, hãy thử lại.");
    } finally {
      setLiking((s) => {
        const next = new Set(s);
        next.delete(id);
        return next;
      });
    }
  };

  const share = async (trip: SavedTrip) => {
    setSharing(trip.id);
    try {
      await publishItinerary(trip.id, "PUBLIC");
      toast.success("Đã gửi chuyến đi. Sau khi quản trị viên duyệt, chuyến đi sẽ xuất hiện trên cộng đồng.");
      await load(true);
      onChanged?.();
    } catch (e) {
      failToast(e, "Không chia sẻ được chuyến đi.");
    } finally {
      setSharing(null);
    }
  };

  const useTrip = async (entry: CommunityEntry) => {
    if (!viewerId) return needLogin();
    try {
      const copy = await useSharedTrip(entry.trip.id);
      toast.success("Đã sao chép về lịch trình của bạn — giờ bạn có thể chỉnh tùy ý.");
      navigate(`/itinerary-detail/${copy.id}`);
    } catch (e) {
      failToast(e, "Không sao chép được chuyến đi.");
    }
  };

  return (
    <>
      <section className={styles.shareStrip}>
        <div className={styles.shareIntro}>
          <div className={styles.shareIcon}><ShareNetwork size={24} weight="bold" /></div>
          <h3>Chia sẻ hành trình của bạn</h3>
          <p>Giúp người khác lên kế hoạch dễ hơn với lịch trình bạn đã đi.</p>
          <ol>
            <li>Chọn một chuyến đi đã lưu</li>
            <li>Quản trị viên kiểm duyệt</li>
            <li>Mọi người xem, thả tim và sao chép</li>
          </ol>
        </div>

        <div className={styles.myTrips}>
          {!viewerId ? (
            <div className={styles.notice}>
              <UsersThree size={22} weight="duotone" />
              <span>
                <button className={styles.linkBtn} onClick={needLogin}>Đăng nhập</button> để chia sẻ chuyến đi của bạn với cộng đồng.
              </span>
            </div>
          ) : mineError ? (
            <StatusState
              type="error"
              title="Không tải được chuyến đi của bạn"
              description={mineError}
              onRetry={() => void load(true)}
            />
          ) : mine.length === 0 ? (
            <div className={styles.notice}>
              <CalendarBlank size={22} weight="duotone" />
              <span>
                Bạn chưa có chuyến đi đã lưu.{" "}
                <button className={styles.linkBtn} onClick={() => navigate("/planner")}>Lên lịch trình với AI</button>
              </span>
            </div>
          ) : (
            mine.map((trip) => {
              const status = trip.visibility === "PRIVATE" ? null : MODERATION[trip.moderation];
              const cover = coverOf(trip);
              const canShare = trip.visibility === "PRIVATE" || trip.moderation === "REJECTED";
              return (
                <div key={trip.id} className={styles.myTrip}>
                  <SafeImg className={styles.thumb} src={cover} fallback={<span className={styles.thumb} />} />
                  <div className={styles.info}>
                    <div className={styles.name}>{trip.title}</div>
                    <div className={styles.meta}>
                      <span>{trip.destination}</span>
                      <span>{daysOf(trip).length} ngày</span>
                      {status && <span className={`${styles.status} ${styles[status.tone]}`}>{status.text}</span>}
                    </div>
                  </div>
                  <div className={styles.actions}>
                    {canShare && (
                      <button className={`${styles.btn} ${styles.teal} ${styles.small}`} disabled={sharing === trip.id} onClick={() => share(trip)}>
                        <ShareNetwork size={16} weight="bold" />
                        {sharing === trip.id ? "Đang gửi…" : trip.moderation === "REJECTED" ? "Gửi lại" : "Chia sẻ"}
                      </button>
                    )}
                    <button className={`${styles.btn} ${styles.ghost} ${styles.small}`} onClick={() => navigate(`/itinerary-detail/${trip.id}`)}>
                      Mở
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      <div className={styles.sectionHead}>
        <div>
          <h2>Chuyến đi từ cộng đồng</h2>
          <p>Lịch trình đã được kiểm duyệt, chi phí tính theo dữ liệu thật của chuyến đi.</p>
        </div>
      </div>

      {error && (
        <div style={{ marginBottom: 20 }}>
          <StatusState
            type="error"
            title="Không tải được chuyến đi cộng đồng"
            description={error}
            onRetry={() => void load(true)}
          />
        </div>
      )}

      {shared === null ? (
        <div className={styles.grid}>{[0, 1, 2].map((i) => <div key={i} className={styles.skeleton} />)}</div>
      ) : shared.length === 0 && !error ? (
        <div className={styles.empty}>
          <div className={styles.emptyIcon}><MapPin size={30} weight="duotone" /></div>
          <h3>Chưa có chuyến đi nào được chia sẻ</h3>
          <p>Hãy là người đầu tiên chia sẻ hành trình của bạn — chỉ cần chọn một chuyến đi đã lưu ở trên.</p>
        </div>
      ) : (
        <div className={styles.grid}>
          {shared.map((entry) => (
            <TripCard
              key={entry.trip.id}
              entry={entry}
              isOwner={viewerId === entry.trip.ownerId}
              liking={liking.has(entry.trip.id)}
              onOpen={() => setOpenId(entry.trip.id)}
              onLike={() => like(entry)}
              onUse={() => useTrip(entry)}
              onOpenOwn={() => navigate(`/itinerary-detail/${entry.trip.id}`)}
            />
          ))}
        </div>
      )}

      {open && (
        <TripModal
          entry={open}
          viewerId={viewerId}
          needLogin={needLogin}
          liking={liking.has(open.trip.id)}
          onClose={() => setOpenId(null)}
          onChange={replaceEntry}
          onLike={() => like(open)}
          onUse={() => useTrip(open)}
        />
      )}
    </>
  );
};


interface CardProps {
  entry: CommunityEntry;
  isOwner: boolean;
  liking: boolean;
  onOpen: () => void;
  onLike: () => void;
  onUse: () => void;
  onOpenOwn: () => void;
}

const TripCard: React.FC<CardProps> = ({ entry, isOwner, liking, onOpen, onLike, onUse, onOpenOwn }) => {
  const { trip } = entry;
  const days = useMemo(() => daysOf(trip), [trip]);
  const cover = coverOf(trip);
  const cost = useMemo(() => costOf(trip), [trip]);
  const firstDay = days[0];
  const preview = (firstDay?.items ?? []).filter((item) => item.kind !== "ACCOMMODATION").slice(0, 3);

  return (
    <article className={styles.card}>
      <div className={styles.cover}>
        <SafeImg src={cover} alt={trip.title} fallback={<span className={styles.coverFallback}><ImageSquare size={42} weight="duotone" /></span>} />
        {entry.averageRating ? (
          <span className={styles.rating}><Star size={13} weight="fill" /> {entry.averageRating.toFixed(1)}</span>
        ) : null}
        <div className={styles.overlay}>
          <span className={styles.price}><Wallet size={14} weight="bold" /> {cost > 0 ? formatVnd(cost) : trip.budgetMinor ? `Ngân sách ~${formatVnd(Number(trip.budgetMinor))}` : "Chưa có giá"}</span>
          <span className={styles.glassTag}><CalendarBlank size={13} weight="bold" /> {days.length} ngày</span>
        </div>
      </div>

      <div className={styles.cardBody}>
        <h3 className={styles.title}>{trip.title}</h3>
        <div className={styles.metaRow}>
          <span><MapPin size={15} weight="bold" /> {trip.destination || "Việt Nam"}</span>
          {trip.travelers ? <span><UsersThree size={15} weight="bold" /> {trip.travelers} người</span> : null}
        </div>

        {firstDay && preview.length > 0 && (
          <div className={styles.timeline}>
            <div className={styles.label}>Lịch trình dự kiến</div>
            <div className={styles.dayHead}>
              <span className={styles.dayBadge}>Ngày 1</span>
              {firstDay.theme && <span className={styles.dayTheme}>{firstDay.theme}</span>}
            </div>
            {preview.map((item, index) => (
              <div key={item.id} className={styles.step}>
                <div className={styles.rail}>
                  <span className={styles.dot} />
                  {index < preview.length - 1 && <span className={styles.line} />}
                </div>
                <div className={styles.stepInfo}>
                  <span className={styles.kind}>{KIND_LABEL[item.kind] ?? item.kind}</span>
                  <span className={styles.time}>{item.startTime || "—"}</span>
                  <p className={styles.what}>{item.title}</p>
                </div>
              </div>
            ))}
            {days.length > 1 && <div className={styles.more}>… và {days.length - 1} ngày khác</div>}
          </div>
        )}

        <div className={styles.cardFoot}>
          <div className={styles.authorRow}>
            <div className={styles.author}>
              <Avatar name={entry.authorName} url={entry.authorAvatar} />
              <span>{entry.authorName || "Thành viên VivuGo"}</span>
            </div>
            <div className={styles.reactions}>
              <button
                className={`${styles.reaction} ${entry.viewerLiked ? `${styles.on} ${styles.pop}` : ""}`}
                onClick={onLike}
                disabled={liking}
                aria-pressed={entry.viewerLiked}
                aria-label={entry.viewerLiked ? "Bỏ thích" : "Thích"}
              >
                <Heart size={16} weight={entry.viewerLiked ? "fill" : "bold"} /> {entry.likeCount}
              </button>
              <button className={styles.reaction} onClick={onOpen} aria-label="Bình luận">
                <ChatCircle size={16} weight="bold" /> {entry.commentCount}
              </button>
            </div>
          </div>
          <div className={styles.cardButtons}>
            <button className={`${styles.btn} ${styles.outline}`} onClick={onOpen}>
              <Eye size={17} weight="bold" /> Chi tiết
            </button>
            {isOwner ? (
              <button className={styles.btn} onClick={onOpenOwn}>
                Lịch trình của bạn <ArrowRight size={16} weight="bold" />
              </button>
            ) : (
              <button className={styles.btn} onClick={onUse}>
                <CopySimple size={17} weight="bold" /> Dùng lịch trình
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
};

interface ModalProps {
  entry: CommunityEntry;
  viewerId: string | null;
  needLogin: () => void;
  liking: boolean;
  onClose: () => void;
  onChange: (entry: CommunityEntry) => void;
  onLike: () => void;
  onUse: () => void;
}

const TripModal: React.FC<ModalProps> = ({ entry, viewerId, needLogin, liking, onClose, onChange, onLike, onUse }) => {
  const { trip } = entry;
  const [comments, setComments] = useState<CommunityComment[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [hover, setHover] = useState(0);
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState("");
  const isOwner = viewerId === trip.ownerId;
  const days = useMemo(() => daysOf(trip), [trip]);
  const cover = coverOf(trip);
  const cost = useMemo(() => costOf(trip), [trip]);

  useEffect(() => {
    fetchComments(trip.id, viewerId ?? undefined).then(setComments).catch(() => setComments([]));
  }, [trip.id, viewerId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const rate = async (score: number) => {
    if (!viewerId) return needLogin();
    try {
      onChange(await rateTrip(trip.id, score));
      toast.success(`Bạn đã chấm ${score} sao cho chuyến đi này.`);
    } catch (e) {
      failToast(e, "Không chấm điểm được.");
    }
  };

  const send = async () => {
    if (!viewerId) return needLogin();
    if (!text.trim()) return;
    setBusy(true);
    try {
      const created = await addComment(trip.id, text);
      setComments((c) => [...c, created]);
      setText("");
      onChange({ ...entry, commentCount: entry.commentCount + 1 });
    } catch (e) {
      failToast(e, "Không gửi được bình luận.");
    } finally {
      setBusy(false);
    }
  };

  const report = async () => {
    if (!viewerId) return needLogin();
    if (reason.trim().length < 10) return void toast.warn("Hãy mô tả lý do ít nhất 10 ký tự.");
    try {
      await reportTrip(trip.id, reason.trim());
      toast.success("Đã gửi báo cáo tới quản trị viên. Cảm ơn bạn!");
      setReporting(false);
      setReason("");
    } catch (e) {
      failToast(e, "Không gửi được báo cáo.");
    }
  };

  const shownStars = hover || entry.viewerRating || 0;

  return (
    <div className={styles.backdrop} onClick={onClose} role="presentation">
      <div className={styles.modal} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={trip.title}>
        <div className={styles.modalHero}>
          <SafeImg src={cover} />
          <button className={styles.close} onClick={onClose} aria-label="Đóng"><X size={20} weight="bold" /></button>
          <div className={styles.heroInfo}>
            <span className={styles.eyebrow} style={{ background: "rgba(255,255,255,0.18)", color: "#fff", marginBottom: 0 }}>
              {entry.authorName === SAMPLE_AUTHOR ? "Lịch trình gợi ý" : "Chuyến đi cộng đồng"}
            </span>
            <h2>{trip.title}</h2>
            <div className={styles.chips}>
              <span className={styles.chip}><MapPin size={14} weight="bold" /> {trip.destination || "Việt Nam"}</span>
              <span className={styles.chip}><CalendarBlank size={14} weight="bold" /> {days.length} ngày</span>
              {trip.travelers ? <span className={styles.chip}><UsersThree size={14} weight="bold" /> {trip.travelers} người</span> : null}
              <span className={styles.chip}><Wallet size={14} weight="bold" /> {cost > 0 ? formatVnd(cost) : trip.budgetMinor ? `Ngân sách ~${formatVnd(Number(trip.budgetMinor))}` : "Chưa có giá"}</span>
            </div>
          </div>
        </div>

        <div className={styles.modalBody}>
          <div>
            {days.map((day, index) => (
              <div key={day.date || index} className={styles.dayCard}>
                <div className={styles.dayTop}>
                  <div className={styles.dayTitle}>
                    <span className={styles.dayNum}>{index + 1}</span>
                    <div>
                      <div>{day.theme || `Ngày ${index + 1}`}</div>
                      {day.date && <div className={styles.dayDate}>{formatDate(day.date)}</div>}
                    </div>
                  </div>
                </div>
                {day.items.map((item, i) => (
                  <div key={item.id} className={styles.step}>
                    <div className={styles.rail}>
                      <span className={styles.dot} />
                      {i < day.items.length - 1 && <span className={styles.line} />}
                    </div>
                    <div className={styles.stepInfo}>
                      <span className={styles.kind}>{KIND_LABEL[item.kind] ?? item.kind}</span>
                      <span className={styles.time}>
                        {item.startTime || "—"}
                        {item.endTime ? ` – ${item.endTime}` : ""}
                      </span>
                      <p className={styles.what}>{item.title}</p>
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>

          <aside className={styles.side}>
            <div className={styles.sideCard}>
              <div className={styles.sideTitle}>Người chia sẻ</div>
              <div className={styles.author}>
                <Avatar name={entry.authorName} url={entry.authorAvatar} large />
                <div>
                  <div style={{ fontSize: 15 }}>{entry.authorName || "Thành viên VivuGo"}</div>
                  <div style={{ color: "#94a3b8", fontSize: 12, fontWeight: 600 }}>{entry.followerCount} người theo dõi</div>
                </div>
              </div>
            </div>

            <div className={styles.sideCard}>
              <div className={styles.statLine}>
                <div><strong>{entry.likeCount}</strong><span>Lượt thích</span></div>
                <div><strong>{entry.commentCount}</strong><span>Bình luận</span></div>
                <div><strong>{entry.averageRating ? entry.averageRating.toFixed(1) : "—"}</strong><span>{entry.ratingCount ?? 0} lượt chấm</span></div>
              </div>
              <div style={{ display: "grid", gap: 10, marginTop: 18 }}>
                {!isOwner && (
                  <button className={`${styles.btn} ${styles.teal}`} onClick={onUse}>
                    <CopySimple size={18} weight="bold" /> Dùng lịch trình này
                  </button>
                )}
                <button
                  className={`${styles.btn} ${styles.ghost} ${entry.viewerLiked ? styles.liked : ""}`}
                  onClick={onLike}
                  disabled={liking}
                  aria-pressed={entry.viewerLiked}
                >
                  <Heart size={18} weight={entry.viewerLiked ? "fill" : "bold"} /> {entry.viewerLiked ? "Đã thích" : "Thích chuyến đi"}
                </button>
              </div>
            </div>

            {!isOwner && (
              <div className={styles.sideCard}>
                <div className={styles.sideTitle}>Chấm điểm chuyến đi</div>
                <div className={styles.starPicker} onMouseLeave={() => setHover(0)}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button key={n} className={n <= shownStars ? styles.on : ""} onMouseEnter={() => setHover(n)} onClick={() => rate(n)} aria-label={`${n} sao`}>
                      <Star size={28} weight="fill" />
                    </button>
                  ))}
                </div>
                <p className={styles.muted} style={{ fontSize: 12, marginTop: 6 }}>
                  {entry.viewerRating ? `Bạn đã chấm ${entry.viewerRating} sao — bấm để đổi.` : "Lịch trình có hữu ích với bạn không?"}
                </p>
              </div>
            )}

            <div className={styles.sideCard}>
              {reporting ? (
                <div className={styles.form}>
                  <div className={styles.sideTitle} style={{ marginBottom: 0 }}>Báo cáo nội dung</div>
                  <textarea className={styles.textarea} style={{ minHeight: 80 }} placeholder="Vì sao chuyến đi này không phù hợp?" value={reason} onChange={(e) => setReason(e.target.value)} />
                  <div style={{ display: "flex", gap: 8 }}>
                    <button className={`${styles.btn} ${styles.small}`} onClick={report}>Gửi báo cáo</button>
                    <button className={`${styles.btn} ${styles.ghost} ${styles.small}`} onClick={() => setReporting(false)}>Hủy</button>
                  </div>
                </div>
              ) : (
                <button className={styles.linkBtn} style={{ color: "#94a3b8", display: "inline-flex", gap: 6, alignItems: "center", fontSize: 13 }} onClick={() => (viewerId ? setReporting(true) : needLogin())}>
                  <Flag size={15} /> Báo cáo nội dung không phù hợp
                </button>
              )}
            </div>
          </aside>
        </div>

        <div className={styles.comments}>
          <div className={styles.sectionHead} style={{ marginTop: 0 }}>
            <h2 style={{ fontSize: "1.25rem" }}>Bình luận ({comments.length})</h2>
          </div>
          {comments.length === 0 && <p className={styles.muted}>Chưa có bình luận nào — hãy là người đầu tiên.</p>}
          {comments.map((c) => (
            <div key={c.id} className={styles.comment}>
              <Avatar name={c.authorName} url={c.authorAvatar} />
              <div className={styles.bubble}>
                <span className={styles.who}>{c.authorName || "Thành viên"}</span>
                <span className={styles.when}>{timeAgo(c.createdAt)}</span>
                <p className={styles.text}>{c.body}</p>
              </div>
            </div>
          ))}
          <div className={styles.composer}>
            <textarea
              maxLength={2000}
              rows={1}
              placeholder={viewerId ? "Viết bình luận…" : "Đăng nhập để bình luận"}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onFocus={() => !viewerId && needLogin()}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void send();
                }
              }}
            />
            <button className={styles.sendBtn} onClick={send} disabled={busy || !text.trim()} aria-label="Gửi bình luận">
              <PaperPlaneRight size={18} weight="fill" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default TripsTab;
