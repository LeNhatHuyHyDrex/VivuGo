import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bed,
  FadersHorizontal,
  MagnifyingGlass,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import styles from "./Stays.module.scss";
import forYouStyles from "../../components/ForYou/ForYouSection.module.scss";
import { reasonLabel } from "../../services/exploreCatalogService";
import TravelCard from "../Explore/components/TravelCard/TravelCard";
import {
  accommodationLabel,
  searchStays,
  type StayItem,
} from "../../services/staysService";

const ACCOMMODATION_TYPES = [
  { value: "", label: "Tất cả" },
  { value: "HOTEL", label: "Khách sạn" },
  { value: "HOMESTAY", label: "Homestay" },
  { value: "VILLA", label: "Villa" },
  { value: "RESORT", label: "Resort" },
  { value: "HOSTEL", label: "Nhà nghỉ" },
  { value: "APARTMENT", label: "Căn hộ" },
  { value: "GUESTHOUSE", label: "Guesthouse" },
];

type SortMode = "relevance" | "price_asc" | "price_desc" | "rating" | "for_you";

interface PriceFilter {
  min: string;
  max: string;
  sort: SortMode;
}

const DEFAULT_PRICE_FILTER: PriceFilter = { min: "", max: "", sort: "relevance" };

const formatVnd = (value: number) =>
  new Intl.NumberFormat("vi-VN").format(value) + "₫";

const Stays: React.FC = () => {
  const navigate = useNavigate();
  const [term, setTerm] = useState("");
  const [city, setCity] = useState("");
  const [accommodationType, setAccommodationType] = useState("");
  const [bookableOnly, setBookableOnly] = useState(false);
  const [priceFilter, setPriceFilter] = useState<PriceFilter>(DEFAULT_PRICE_FILTER);
  const [draftFilter, setDraftFilter] = useState<PriceFilter>(DEFAULT_PRICE_FILTER);
  const [filterOpen, setFilterOpen] = useState(false);
  const [stays, setStays] = useState<StayItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [hasSearched, setHasSearched] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [nextOffset, setNextOffset] = useState(0);
  const [total, setTotal] = useState<number | null>(null);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState("");
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const requestIdRef = useRef(0);
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const controllerRef = useRef<AbortController | null>(null);

  const load = useCallback(async () => {
    controllerRef.current?.abort();
    const requestId = ++requestIdRef.current;
    const controller = new AbortController();
    controllerRef.current = controller;
    setIsLoading(true);
    setError("");
    setMoreError("");
    try {
      const page = await searchStays({
        q: term || undefined,
        city: city || undefined,
        accommodationType: accommodationType || undefined,
        bookableOnly,
        sort: priceFilter.sort === "for_you" ? "for_you" : undefined,
        signal: controller.signal,
      });
      if (requestId !== requestIdRef.current) return;
      setStays(page.items);
      setHasMore(page.hasMore);
      setNextOffset(page.nextOffset);
      setTotal(page.total);
      setHasSearched(true);
    } catch {
      if (requestId !== requestIdRef.current || controller.signal.aborted) return;
      setError("Không thể tải danh sách chỗ ở. Vui lòng thử lại sau.");
    } finally {
      if (requestId === requestIdRef.current) setIsLoading(false);
    }
  }, [term, city, accommodationType, bookableOnly, priceFilter.sort]);

  const loadMore = useCallback(async () => {
    if (isLoadingMore || !hasMore) return;
    const requestId = requestIdRef.current;
    setIsLoadingMore(true);
    setMoreError("");
    try {
      const page = await searchStays({
        q: term || undefined,
        city: city || undefined,
        accommodationType: accommodationType || undefined,
        bookableOnly,
        sort: priceFilter.sort === "for_you" ? "for_you" : undefined,
        offset: nextOffset,
      });
      // A filter change while this was in flight bumps requestIdRef; drop the stale page.
      if (requestId !== requestIdRef.current) return;
      setStays((current) => {
        const seen = new Set(current.map((item) => item.id));
        return [...current, ...page.items.filter((item) => !seen.has(item.id))];
      });
      setHasMore(page.hasMore);
      setNextOffset(page.nextOffset);
      setTotal(page.total);
    } catch {
      if (requestId === requestIdRef.current) setMoreError("Không tải thêm được. Vui lòng thử lại.");
    } finally {
      setIsLoadingMore(false);
    }
  }, [isLoadingMore, hasMore, term, city, accommodationType, bookableOnly, nextOffset, priceFilter.sort]);

  useEffect(() => {
    controllerRef.current?.abort();
    requestIdRef.current += 1;
    // A filter change bumps requestIdRef, so an in-flight "Xem thêm" page is discarded.
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    searchTimerRef.current = setTimeout(() => void load(), 350);
    return () => {
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
      controllerRef.current?.abort();
    };
  }, [load]);

  // Close the popover on outside click.
  useEffect(() => {
    if (!filterOpen) return;
    function handleClick(event: MouseEvent) {
      if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
        setFilterOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [filterOpen]);

  const visibleStays = useMemo(() => {
    let list = [...stays];
    const min = Number(priceFilter.min) || 0;
    const max = Number(priceFilter.max) || Number.POSITIVE_INFINITY;
    const hasPriceBound = priceFilter.min !== "" || priceFilter.max !== "";
    list = list.filter(
      (stay) =>
        !hasPriceBound ||
        (stay.priceFrom !== undefined && stay.priceFrom >= min && stay.priceFrom <= max)
    );
    if (priceFilter.sort === "price_asc") {
      list.sort((a, b) => (a.priceFrom ?? Number.MAX_VALUE) - (b.priceFrom ?? Number.MAX_VALUE));
    } else if (priceFilter.sort === "price_desc") {
      list.sort((a, b) => (b.priceFrom ?? -1) - (a.priceFrom ?? -1));
    } else if (priceFilter.sort === "rating") {
      list.sort((a, b) => (b.ratingAvg ?? -1) - (a.ratingAvg ?? -1));
    }
    return list;
  }, [stays, priceFilter]);

  const activeFilterCount =
    (priceFilter.min ? 1 : 0) +
    (priceFilter.max ? 1 : 0) +
    (priceFilter.sort !== "relevance" ? 1 : 0);

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    void load();
  }

  function openFilter() {
    setDraftFilter(priceFilter);
    setFilterOpen((open) => !open);
  }

  function applyFilter() {
    setPriceFilter(draftFilter);
    setFilterOpen(false);
  }

  function resetFilter() {
    setDraftFilter(DEFAULT_PRICE_FILTER);
    setPriceFilter(DEFAULT_PRICE_FILTER);
  }

  const hasDiscovery = visibleStays.some((item) => item.bookability === "DISCOVERY_ONLY");

  return (
    <div className={styles.staysPage}>
      <section className={styles.hero}>
        <motion.h1
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          Tìm chỗ ở cho chuyến đi
        </motion.h1>
        <motion.p
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.08 }}
        >
          Khách sạn, homestay, villa, resort… Nơi có thể đặt trực tiếp trên VivuGo
          được đối tác xác thực và có phòng thật theo ngày.
        </motion.p>

        <form className={styles.searchBar} onSubmit={handleSubmit}>
          <input
            type="text"
            placeholder="Tên chỗ ở, địa điểm…"
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            aria-label="Tìm chỗ ở"
          />
          <input
            type="text"
            placeholder="Thành phố (VD: Đà Nẵng)"
            value={city}
            onChange={(event) => setCity(event.target.value)}
            aria-label="Thành phố"
          />
          <div className={styles.filterWrap} ref={popoverRef}>
            <button
              type="button"
              className={`${styles.filterButton} ${filterOpen || activeFilterCount > 0 ? styles.active : ""}`}
              onClick={openFilter}
              aria-expanded={filterOpen}
            >
              <FadersHorizontal size={17} weight="bold" />
              Bộ lọc
              {activeFilterCount > 0 && (
                <span className={styles.filterBadge}>{activeFilterCount}</span>
              )}
            </button>
            <AnimatePresence>
              {filterOpen && (
                <motion.div
                  className={styles.popover}
                  initial={{ opacity: 0, y: -8, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8, scale: 0.97 }}
                  transition={{ duration: 0.18 }}
                >
                  <p className={styles.popoverTitle}>
                    <FadersHorizontal size={16} weight="bold" /> Bộ lọc nâng cao
                  </p>
                  <div className={styles.popoverField}>
                    <span>Khoảng giá mỗi đêm</span>
                    <div className={styles.rangeRow}>
                      <input
                        type="number"
                        min={0}
                        placeholder="Tối thiểu"
                        value={draftFilter.min}
                        onChange={(event) =>
                          setDraftFilter((f) => ({ ...f, min: event.target.value }))
                        }
                      />
                      <span>—</span>
                      <input
                        type="number"
                        min={0}
                        placeholder="Tối đa"
                        value={draftFilter.max}
                        onChange={(event) =>
                          setDraftFilter((f) => ({ ...f, max: event.target.value }))
                        }
                      />
                    </div>
                  </div>
                  <div className={styles.popoverField}>
                    <span>Sắp xếp theo</span>
                    <div className={styles.sortRow}>
                      {(
                        [
                          ["relevance", "Phù hợp nhất"],
                          ["price_asc", "Giá thấp → cao"],
                          ["price_desc", "Giá cao → thấp"],
                          ["rating", "Đánh giá cao"],
                          ["for_you", "Phù hợp với bạn"],
                        ] as [SortMode, string][]
                      ).map(([value, label]) => (
                        <button
                          key={value}
                          type="button"
                          className={draftFilter.sort === value ? styles.active : ""}
                          onClick={() => setDraftFilter((f) => ({ ...f, sort: value }))}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className={styles.popoverField}>
                    <span>
                      Khoảng cách tới bạn / trung tâm thành phố — sắp ra mắt khi VivuGo
                      bật định vị trên trình duyệt của bạn.
                    </span>
                  </div>
                  <div className={styles.popoverActions}>
                    <button type="button" className={styles.popoverReset} onClick={resetFilter}>
                      Xóa lọc
                    </button>
                    <button type="button" className={styles.popoverApply} onClick={applyFilter}>
                      Áp dụng
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          <button type="submit" className={styles.searchButton} disabled={isLoading}>
            <MagnifyingGlass size={18} weight="bold" />
            {isLoading ? "Đang tìm…" : "Tìm kiếm"}
          </button>
        </form>

        <label className={styles.bookableToggle}>
          <input
            type="checkbox"
            checked={bookableOnly}
            onChange={(event) => setBookableOnly(event.target.checked)}
            aria-label="Chỉ hiển thị nơi có thể đặt trực tiếp"
          />
          <span>
            Chỉ hiển thị nơi <strong>có thể đặt trực tiếp</strong> trên VivuGo
          </span>
        </label>

        <div className={styles.typeChips}>
          {ACCOMMODATION_TYPES.map((type) => (
            <button
              key={type.value}
              type="button"
              className={`${styles.chip} ${accommodationType === type.value ? styles.chipActive : ""}`}
              onClick={() => setAccommodationType(type.value)}
            >
              {type.label}
            </button>
          ))}
        </div>
      </section>

      {!bookableOnly && hasDiscovery && (
        <div className={styles.discoveryNotice}>
          <div className={styles.noticeCard}>
            <WarningCircle size={20} weight="fill" />
            <span>
              Một số kết quả lấy từ Google Maps — bạn xem thông tin và liên hệ
              trực tiếp với chỗ ở. Chỉ chỗ ở có nút
              &quot;Đặt phòng&quot; mới giữ phòng và thanh toán trên VivuGo.
            </span>
          </div>
        </div>
      )}

      <label> Sắp xếp: <select value={priceFilter.sort} onChange={(event) => {
        const sort = event.target.value as SortMode;
        setPriceFilter((filter) => ({ ...filter, sort }));
        setDraftFilter((filter) => ({ ...filter, sort }));
      }}><option value="relevance">Mặc định</option><option value="for_you">Phù hợp với bạn</option><option value="price_asc">Giá thấp → cao</option><option value="price_desc">Giá cao → thấp</option><option value="rating">Đánh giá cao</option></select></label>

      {isLoading ? (
        <div className={styles.skeletonGrid} aria-busy="true">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className={styles.skeletonCard} />
          ))}
        </div>
      ) : (
        <section className={styles.results} aria-label="Kết quả chỗ ở">
          {error ? (
            <div className={styles.empty}>
              <h3>Có lỗi xảy ra</h3>
              <p>{error}</p>
              <button type="button" className={styles.loadMoreBtn} onClick={() => void load()}>
                Thử lại
              </button>
            </div>
          ) : visibleStays.length === 0 ? (
            <div className={styles.empty}>
              <Bed size={40} weight="light" />
              <h3 style={{ marginTop: "0.8rem" }}>
                {hasSearched ? "Không tìm thấy chỗ ở phù hợp" : "Bắt đầu tìm kiếm"}
              </h3>
              <p>
                Thử từ khóa khác, bỏ bớt bộ lọc, hoặc tắt chế độ &quot;chỉ đặt trực
                tiếp&quot; để xem thêm kết quả từ Google Maps.
              </p>
            </div>
          ) : (
            visibleStays.map((stay, index) => (
              <motion.div
                key={stay.id}
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: Math.min(index * 0.05, 0.4) }}
              >
                <TravelCard
                  impression={{ entityType: "ACCOMMODATION", entityId: stay.id, surface: "stays", city: stay.city, position: index }}
                  image={stay.image}
                  title={stay.name}
                  rating={stay.ratingAvg ?? null}
                  location={[stay.addressLine, stay.city].filter(Boolean).join(", ")}
                  description={stay.description || `${accommodationLabel(stay.accommodationType)}${stay.bookable ? " · Đặt được trực tiếp" : ""}`}
                  priceCurrency={stay.priceCurrency}
                  priceNote={stay.priceCurrency && stay.priceCurrency !== "VND" ? "Giá tham khảo từ Google, có thể thay đổi" : undefined}
                  price={stay.priceFrom}
                  onDetail={stay.detailHref ? () => {
                    if (stay.detailIsExternal) window.open(stay.detailHref, "_blank", "noopener,noreferrer");
                    else navigate(stay.detailHref);
                  } : undefined}
                  hideDetailAction
                >
                  {stay.ratingAvg !== undefined && (
                    <p className={styles.ratingMeta}>
                      {stay.ratingAvg.toFixed(1)} / 5 · {stay.ratingCount ?? 0} đánh giá
                    </p>
                  )}
                  {stay.priceFrom !== undefined && (
                    <p
                      className={styles.priceBadge}
                      title={stay.priceCurrency && stay.priceCurrency !== "VND" ? "Giá tham khảo từ Google, có thể thay đổi" : undefined}
                    >
                      {stay.priceCurrency && stay.priceCurrency !== "VND" ? (
                        <>≈ {stay.priceCurrency === "USD" ? "$" : stay.priceCurrency === "EUR" ? "€" : `${stay.priceCurrency} `}{stay.priceFrom.toLocaleString("vi-VN")}<small>/đêm (tham khảo)</small></>
                      ) : (
                        <>từ {formatVnd(stay.priceFrom)}<small>/đêm</small></>
                      )}
                    </p>
                  )}
                  <span
                    className={`${styles.sourceBadge} ${stay.sourceKind === "GOOGLE_PLACES" ? styles.discovery : styles.partner}`}
                  >
                    {stay.sourceKind === "GOOGLE_PLACES" ? `Nguồn: ${stay.sourceLabel}` : stay.sourceLabel}
                  </span>
                  {stay.freshnessLabel && (
                    <span className={styles.freshnessBadge}>
                      {stay.freshnessLabel}
                    </span>
                  )}
                  {stay.bookable && stay.detailHref && (
                    <div className={styles.cardActions}>
                      <button
                        type="button"
                        className={styles.bookBtn}
                        onClick={() => {
                          if (stay.detailIsExternal) window.open(stay.detailHref, "_blank", "noopener,noreferrer");
                          else navigate(`${stay.detailHref}#booking`);
                        }}
                      >
                        Đặt phòng
                      </button>
                    </div>
                  )}
                  {!stay.bookable && stay.website && (
                    <div className={styles.cardActions}>
                      <button
                        type="button"
                        className={styles.viewBtn}
                        onClick={() => window.open(stay.website, "_blank", "noopener,noreferrer")}
                      >
                        Xem trang web
                      </button>
                    </div>
                  )}
                  {stay.personalization?.matchPercent != null && <div className={forYouStyles.body}><strong>Phù hợp {stay.personalization.matchPercent}%</strong>{stay.personalization.reasons?.[0] && <small>{reasonLabel(stay.personalization.reasons[0])}</small>}</div>}
                </TravelCard>
              </motion.div>
            ))
          )}
          {!error && (hasMore || (total !== null && stays.length > 0)) && (
            <div className={styles.loadMoreWrap}>
              {hasMore && (
                <button
                  type="button"
                  className={styles.loadMoreBtn}
                  onClick={() => void loadMore()}
                  disabled={isLoadingMore}
                >
                  {isLoadingMore ? "Đang tải…" : "Xem thêm"}
                </button>
              )}
              {total !== null && (
                <span className={styles.loadMoreHint}>
                  Đang hiển thị {stays.length} / {total} chỗ ở
                </span>
              )}
              {moreError && <span role="alert" className={styles.loadMoreHint}>{moreError}</span>}
            </div>
          )}
        </section>
      )}
    </div>
  );
};

export default Stays;
