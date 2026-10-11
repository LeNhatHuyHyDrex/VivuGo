import React, { useState, useRef, useEffect, useMemo } from "react";
import { type LodgingStay, type RoutePoint, type TravelMetric, type TripMeta } from "../../types";
import { toast } from "react-toastify";
import { getWeatherForecast, type WeatherData } from "../../../../services/weatherService";
import { reviewBudget, type BudgetReview, type ReplacementCandidate } from "../../../../services/planToolService";
import { apiErrorMessage } from "../../../../utils/apiError";
import {
  costBuckets,
  dateOfDay,
  dayActivityCost,
  estimateLeg,
  formatVnd,
  hasRealCoords,
  totalTripCost,
} from "../../itineraryModel";
import styles from "./ItinerarySidebar.module.scss";
import PlaceCard from "../PlaceCard/PlaceCard";
import LodgingCard, { type LodgingRole } from "../LodgingCard/LodgingCard";
import type { MyBooking } from "../../../../services/bookingService";
import {
  ChartBar,
  Money,
  CalendarBlank,
  MapPin,
  PlayCircle,
  StopCircle,
  PlusCircle,
  RocketLaunch,
  X,
  DotsThreeOutlineVertical,
  CaretLeft,
  PersonSimpleWalk,
  Moped,
  Car,
  Sun,
  CloudSun,
  CloudRain,
  MagicWand,
  Info,
  House,
  ForkKnife,
  Ticket,
  ShareNetwork,
  CheckCircle,
  Bed,
} from "@phosphor-icons/react";
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { arrayMove, SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";

interface Props {
  points: RoutePoint[];
  lodging: LodgingStay | null;
  lodgingBooking?: MyBooking | null;
  meta: TripMeta;
  isSaved: boolean;
  isDirty: boolean;
  activePointId: string | null;
  lodgingActive: boolean;
  onPointClick: (id: string) => void;
  onFocusLodging: () => void;
  isPreviewing: boolean;
  onTogglePreview: () => void;
  onOpenAddModal: () => void;
  metrics?: Record<string, TravelMetric>;
  activeDay: number;
  setActiveDay: (day: number) => void;
  onOpenNavigation: (lat: number, lng: number, name: string) => void;
  onOptimize: () => void;
  isMapExpanded?: boolean;
  onToggleMap?: () => void;
  onSave: () => void;
  onShare: () => void;
  isSaving?: boolean;
  isLoading?: boolean;
  onDeleteSpot?: (id: string) => void;
  onEditSpot?: (point: RoutePoint) => void;
  onReplaceSpot?: (current: RoutePoint, next: ReplacementCandidate) => void;
  onPriceChange?: (updated: RoutePoint) => void;
  onReorder?: (newPoints: RoutePoint[]) => void;
  onSwapLodging: () => void;
  onBookLodging: () => void;
  onLodgingPriceChange: (pricePerNight: number) => void;
  hasOptimized?: boolean;
  showNearby?: boolean;
}

const minutesOf = (time: string) => {
  const [h, m] = String(time).split(":").map(Number);
  return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : NaN;
};

const ItinerarySidebar: React.FC<Props> = ({
  points,
  lodging,
  lodgingBooking = null,
  meta,
  isSaved,
  isDirty,
  activePointId,
  lodgingActive,
  onPointClick,
  onFocusLodging,
  isPreviewing,
  onTogglePreview,
  onOpenAddModal,
  metrics = {},
  activeDay,
  setActiveDay,
  onOpenNavigation,
  onOptimize,
  onToggleMap,
  onSave,
  onShare,
  isSaving = false,
  isLoading = false,
  onDeleteSpot,
  onEditSpot,
  onReplaceSpot,
  onPriceChange,
  onReorder,
  onSwapLodging,
  onBookLodging,
  onLodgingPriceChange,
  hasOptimized = false,
  showNearby = false,
}) => {
  const [showStats, setShowStats] = useState(false);
  const [showFooter, setShowFooter] = useState(true);
  const [weatherMap, setWeatherMap] = useState<Record<string, WeatherData>>({});
  const [budgetReview, setBudgetReview] = useState<BudgetReview | null>(null);
  const [isReviewing, setIsReviewing] = useState(false);
  const statsRef = useRef<HTMLDivElement>(null);

  const totalCost = totalTripCost({ points, lodging });
  const plannedBudget = meta.budget;
  const isOverBudget = plannedBudget > 0 && totalCost > plannedBudget;
  const budgetProgress = plannedBudget > 0 ? (totalCost / plannedBudget) * 100 : 0;
  const dayCount = Math.max(meta.dayCount, ...points.map((p) => p.day || 1), 1);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }));

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = points.findIndex((p) => p.id === active.id);
    const newIndex = points.findIndex((p) => p.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;
    // Only reorder inside the same day.
    if ((points[oldIndex].day || 1) !== (points[newIndex].day || 1)) return;
    onReorder?.(arrayMove(points, oldIndex, newIndex));
  };

  // Honest conflict: only an actual overlap with the next stop of the same day.
  const getConflict = (point: RoutePoint, next?: RoutePoint) => {
    if (!next) return null;
    const end = point.endTime ? minutesOf(point.endTime) : NaN;
    const nextStart = minutesOf(next.time);
    if (Number.isFinite(end) && Number.isFinite(nextStart) && end > nextStart) {
      return "Giờ kết thúc trùng với địa điểm tiếp theo. Nhấn 'Tối ưu' để sắp xếp lại.";
    }
    return null;
  };

  const hasConflicts = useMemo(() => {
    for (let day = 1; day <= dayCount; day++) {
      const list = points.filter((p) => (p.day || 1) === day);
      for (let i = 0; i < list.length - 1; i++) if (getConflict(list[i], list[i + 1])) return true;
    }
    return false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [points, dayCount]);

  const handleSaveClick = () => {
    if (hasConflicts) {
      toast.warning("Lịch trình có giờ trùng nhau — vẫn lưu được, bạn có thể bấm 'Tối ưu' để sắp xếp lại.");
    }
    onSave();
  };

  // Weather: from the lodging (the day's base) or the first stop with real coordinates.
  const weatherAnchor = useMemo(
    () => (hasRealCoords(lodging) ? { lat: lodging!.lat as number, lng: lodging!.lng as number } : points.find((p) => hasRealCoords(p))),
    [lodging, points],
  );
  useEffect(() => {
    if (!weatherAnchor) return;
    let cancelled = false;
    getWeatherForecast(weatherAnchor.lat, weatherAnchor.lng)
      .then((data) => !cancelled && setWeatherMap(data.daily))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [weatherAnchor?.lat, weatherAnchor?.lng]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (showStats && statsRef.current && !statsRef.current.contains(event.target as Node)) setShowStats(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [showStats]);

  const dailyPoints = points.filter((p) => Number(p.day || 1) === Number(activeDay));

  const getWeatherIcon = (code: number) => {
    if (code === 0) return <Sun size={14} weight="fill" />;
    if (code <= 3) return <CloudSun size={14} weight="fill" />;
    if (code <= 65 || (code >= 80 && code <= 82)) return <CloudRain size={14} weight="fill" />;
    if (code >= 95) return <CloudRain size={14} weight="fill" />;
    return <CloudSun size={14} weight="fill" />;
  };

  // Only a real forecast for that exact date — never recycled from another day.
  const getDayWeather = (day: number) => {
    const live = weatherMap[dateOfDay(meta.startDate, day)];
    if (live) return { weatherCode: live.weatherCode, temp: live.temp, rain: null as number | null };
    const planned = meta.dayWeather[day];
    // Plan forecast has no WMO code: derive the icon from rain probability.
    return planned ? { weatherCode: planned.rain >= 60 ? 61 : planned.rain >= 30 ? 3 : 0, temp: planned.temp, rain: planned.rain } : null;
  };

  const formatDayLabel = (day: number) => {
    const date = new Date(`${dateOfDay(meta.startDate, day)}T00:00:00`);
    if (isNaN(date.getTime())) return "--/--";
    const weekday = new Intl.DateTimeFormat("vi-VN", { weekday: "short" }).format(date);
    const dayMonth = new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit" }).format(date);
    return `${weekday}, ${dayMonth}`;
  };

  const startDateLabel = (() => {
    const date = new Date(`${meta.startDate}T00:00:00`);
    return isNaN(date.getTime()) ? meta.startDate : new Intl.DateTimeFormat("vi-VN").format(date);
  })();

  const getSmartInsights = (dayList: RoutePoint[]) => {
    const tips: string[] = [];
    if (dayList.length === 0) return ["Ngày này đang trống — hãy thêm địa điểm hoặc nghỉ ngơi tại chỗ ở."];
    if (dayList.some((p) => p.type === "attraction" || p.type === "other"))
      tips.push("Mang theo kem chống nắng và mũ vì sẽ tham quan ngoài trời.");
    if (dayList.some((p) => p.type === "restaurant")) tips.push("Giờ ăn cao điểm thường đông, nên đặt bàn trước.");
    if (dayList.some((p) => /biển|bãi/i.test(p.name))) tips.push("Chuẩn bị đồ bơi và khăn tắm nếu bạn muốn xuống biển.");
    if (dayList.length > 4) tips.push("Hôm nay di chuyển khá nhiều, nhớ mang sạc dự phòng.");
    if (tips.length === 0) tips.push("Kiểm tra giờ mở cửa của các địa điểm trước khi khởi hành.");
    return tips.slice(0, 2);
  };
  const dailyInsights = getSmartInsights(dailyPoints);

  const lodgingRole: LodgingRole = activeDay === 1 ? "arrive" : activeDay >= dayCount && dayCount > 1 ? "depart" : "stay";

  const renderLeg = (
    key: string,
    label: string,
    leg: { meters: number; minutes: number } | null,
    color: string,
    icon?: React.ReactNode,
  ) => (
    <div className={styles.timelineConnector} key={key}>
      <div className={styles.flowingLine} style={{ background: color }}></div>
      <div className={styles.distanceBubble}>
        {leg ? (
          <>
            {icon ?? (leg.meters < 1000 ? <PersonSimpleWalk size={14} weight="fill" /> : leg.meters < 5000 ? <Moped size={14} weight="fill" /> : <Car size={14} weight="fill" />)}
            <span>
              {label} <b>{(leg.meters / 1000).toFixed(1)} km</b> • {leg.minutes} phút
            </span>
          </>
        ) : (
          <span>
            {label} · chưa tính được khoảng cách
          </span>
        )}
      </div>
    </div>
  );

  const renderTimeline = () => {
    const color = "#0ea5e9";
    const first = dailyPoints[0];
    const last = dailyPoints[dailyPoints.length - 1];
    return (
      <div className={styles.timeGroup}>
        <div className={styles.groupHeader}>
          <div className={styles.iconBox} style={{ color, background: `${color}15` }}>
            <CalendarBlank size={20} weight="fill" />
          </div>
          <h3 className={styles.groupTitle}>Lộ trình Ngày {activeDay}</h3>
          <span className={styles.countBadge}>{dailyPoints.length} địa điểm</span>
        </div>

        <div className={styles.groupContent}>
          {lodging && (
            <>
              <LodgingCard
                lodging={lodging}
                role={lodgingRole}
                active={lodgingActive}
                booking={lodgingBooking}
                onFocus={onFocusLodging}
                onSwap={onSwapLodging}
                onBook={onBookLodging}
                onPriceChange={onLodgingPriceChange}
                onNavigate={hasRealCoords(lodging) ? () => onOpenNavigation(lodging.lat as number, lodging.lng as number, lodging.name) : undefined}
              />
              {first && renderLeg("from-lodging", "Từ chỗ ở", estimateLeg(lodging, first), "#8b5cf6", <Bed size={14} weight="fill" />)}
            </>
          )}
          <SortableContext items={dailyPoints.map((p) => p.id)} strategy={verticalListSortingStrategy}>
            {dailyPoints.map((point, idx) => {
              const next = dailyPoints[idx + 1];
              const metric = next ? metrics[`${point.id}-${next.id}`] : undefined;
              return (
                <React.Fragment key={point.id}>
                  <PlaceCard
                    point={point}
                    index={idx + 1}
                    isActive={activePointId === point.id}
                    onClick={() => onPointClick(point.id)}
                    onOpenNavigation={onOpenNavigation}
                    onEdit={onEditSpot}
                    onDelete={onDeleteSpot}
                    onReplace={onReplaceSpot}
                    onPriceChange={onPriceChange}
                    conflictMsg={getConflict(point, next)}
                  />
                  {next && (
                    <div className={styles.timelineConnector}>
                      <div className={styles.flowingLine} style={{ background: color }}></div>
                      <div className={styles.distanceBubble}>
                        {!metric ? (
                          <span className={styles.calculating}>...</span>
                        ) : metric.note === "same-place" ? (
                          <>
                            <PersonSimpleWalk size={14} weight="fill" />
                            <span>Cùng vị trí</span>
                          </>
                        ) : metric.note === "unknown-coords" ? (
                          <span>Chưa tính được khoảng cách</span>
                        ) : (
                          (() => {
                            const dist = parseFloat(metric.distance);
                            const Icon = dist < 1 ? PersonSimpleWalk : dist < 5 ? Moped : Car;
                            return (
                              <>
                                <Icon size={14} weight="fill" />
                                <span>
                                  <b>{metric.distance} km</b> • {metric.duration} phút
                                </span>
                              </>
                            );
                          })()
                        )}
                      </div>
                    </div>
                  )}
                </React.Fragment>
              );
            })}
          </SortableContext>
          {lodging && last && renderLeg("to-lodging", "Về chỗ ở", estimateLeg(last, lodging), "#8b5cf6", <House size={14} weight="fill" />)}
        </div>
      </div>
    );
  };

  const buckets = costBuckets({ points, lodging });
  const handleReview = async () => {
    setIsReviewing(true);
    try {
      const res = await reviewBudget({
        budgetMinor: plannedBudget,
        items: [
          // The stay counts ONCE, as a single item with its whole-trip total.
          ...(lodging ? [{ type: "ACCOMMODATION", estimatedCostMinor: lodging.total, costSource: lodging.costSource }] : []),
          ...points.map((p) => ({
            type: p.type === "restaurant" ? "RESTAURANT" : "PLACE",
            estimatedCostMinor: Math.trunc(Number(p.estimatedCost) || 0),
            costSource: p.costSource || "UNKNOWN",
          })),
        ],
      });
      setBudgetReview(res);
      toast.success(res.computedLocally ? "Đã đánh giá ngân sách (tính ngay trên máy vì chưa kết nối được máy chủ)." : "AI đã hoàn thành đánh giá ngân sách!");
    } catch (err) {
      toast.error(apiErrorMessage(err, "Chưa đánh giá được ngân sách."), { position: "top-right" });
    } finally {
      setIsReviewing(false);
    }
  };

  return (
    <aside className={styles.itinerarySidebar}>
      <div className={styles.itiSidebarHeader}>
        <div className={styles.topBar}>
          <div className={styles.locationTag}>
            <MapPin size={14} weight="fill" />
            <span>{meta.destination || "Việt Nam"}</span>
          </div>
          <div className={styles.dateTag}>
            <span>
              {startDateLabel} · {dayCount} ngày{lodging ? ` ${lodging.nights} đêm` : ""}
            </span>
          </div>

          <div className={styles.headerRight}>
            <div
              className={`${styles.budgetWidget} ${isOverBudget ? styles.overBudget : ""}`}
              title={`Tổng chi phí dự kiến: ${totalCost.toLocaleString("vi-VN")}đ${plannedBudget > 0 ? ` / Ngân sách: ${plannedBudget.toLocaleString("vi-VN")}đ` : ""}`}
            >
              {isOverBudget ? <Info size={18} weight="fill" color="#ef4444" /> : <Money size={18} weight="duotone" color="#10b981" />}
              <span>{totalCost > 0 ? formatVnd(totalCost) : "Chưa có giá"}</span>
              {isOverBudget && <span className={styles.warningText}>Vượt!</span>}
            </div>

            <button
              type="button"
              className={`${styles.topActionBtn} ${showStats ? styles.active : ""}`}
              onClick={() => setShowStats(!showStats)}
              title="Xem ngân sách dự kiến"
            >
              <div className={styles.statsIcon}>
                <ChartBar size={20} weight="fill" />
              </div>
            </button>
          </div>
        </div>

        <h1 className={styles.itiMainTitle}>{meta.title || "Lộ trình khám phá"}</h1>

        <div className={styles.itiDaysTabs}>
          <div className={styles.tabsTrack}>
            {Array.from({ length: dayCount }, (_, index) => {
              const day = index + 1;
              const weather = getDayWeather(day);
              const cost = dayActivityCost(points, day);
              return (
                <button
                  type="button"
                  key={`day-${day}`}
                  className={`${styles.dayTab} ${!showStats && activeDay === day ? styles.dayTabActive : ""}`}
                  onClick={() => {
                    setActiveDay(day);
                    setShowStats(false);
                  }}
                  title={`Xem lịch trình ngày ${day}`}
                >
                  <span className={styles.dayNum}>Ngày {day}</span>
                  <span className={styles.dayDate}>{formatDayLabel(day)}</span>
                  {weather && (
                    <div className={styles.tabWeather}>
                      {getWeatherIcon(weather.weatherCode)}
                      <span>{weather.temp}°C{weather.rain !== null && weather.rain >= 30 ? ` · mưa ${weather.rain}%` : ""}</span>
                    </div>
                  )}
                  <div className={styles.dayCost} title="Chi phí hoạt động & ăn uống trong ngày (chưa gồm chỗ ở)">
                    <span>{cost > 0 ? formatVnd(cost) : "Chưa có giá"}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <button type="button" className={styles.collapseSidebarBtn} onClick={onToggleMap} title="Thu gọn danh sách">
          <CaretLeft size={20} weight="bold" />
        </button>
      </div>

      <div className={styles.itiContentScrollable}>
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          {isLoading ? (
            <div className={styles.loadingSkeleton}>
              {[1, 2, 3].map((i) => (
                <div key={i} className={styles.skeletonCard}>
                  <div className={styles.sImg}></div>
                  <div className={styles.sInfo}>
                    <div className={`${styles.sLine} ${styles.sTitle}`}></div>
                    <div className={`${styles.sLine} ${styles.sMeta}`}></div>
                    <div className={`${styles.sLine} ${styles.sNote}`}></div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <>
              {!showStats && (
                <div className={styles.aiInsightsBox}>
                  <div className={styles.insightHeader}>
                    <div className={styles.aiIcon}>
                      <MagicWand size={20} weight="fill" />
                    </div>
                    <div className={styles.insightTitle}>
                      {meta.dayThemes[activeDay] ? meta.dayThemes[activeDay] : "Gợi ý thông minh (AI Insights)"}
                    </div>
                  </div>
                  <div className={styles.insightContent}>
                    {meta.dayWhy[activeDay] && (
                      <div className={styles.insightItem}>
                        <MagicWand size={16} weight="bold" className={styles.infoIcon} />
                        <p>
                          <b>Vì sao xếp như vậy: </b>
                          {meta.dayWhy[activeDay]}
                        </p>
                      </div>
                    )}
                    {dailyInsights.map((tip, idx) => (
                      <div key={idx} className={styles.insightItem}>
                        <Info size={16} weight="bold" className={styles.infoIcon} />
                        <p>{tip}</p>
                      </div>
                    ))}
                    {activeDay === 1 &&
                      meta.warnings.slice(0, 3).map((warning, idx) => (
                        <div key={`w-${idx}`} className={styles.insightItem}>
                          <Info size={16} weight="bold" className={styles.infoIcon} />
                          <p>{warning}</p>
                        </div>
                      ))}
                  </div>
                  <div className={styles.insightFooter}>Dựa trên lịch trình ngày {activeDay} của bạn</div>
                </div>
              )}
              {!showStats ? (
                <div className={styles.itineraryTimeline} key={activeDay}>
                  {renderTimeline()}
                  {dailyPoints.length === 0 && (
                    <div className={styles.emptyDay}>
                      <div className={styles.emptyIcon}>
                        <CalendarBlank size={32} weight="bold" />
                      </div>
                      <p>Hôm nay chưa có lịch trình nào.</p>
                      <div className={styles.emptyActions}>
                        <span onClick={onOpenAddModal}>Thêm địa điểm ngay</span>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className={styles.statsBox} data-aos="zoom-in" ref={statsRef}>
                  <div className={styles.statsGlass}>
                    <h3 className={styles.statsTitle}>Kiểm tra ngân sách</h3>

                    {plannedBudget > 0 && (
                      <div className={styles.budgetStatusInfo}>
                        <div className={styles.progressContainer}>
                          <div
                            className={`${styles.progressBar} ${isOverBudget ? styles.barOver : ""}`}
                            style={{ width: `${Math.min(budgetProgress, 100)}%` }}
                          ></div>
                        </div>
                        <div className={styles.budgetMeta}>
                          <span>
                            Đã dùng: <b>{budgetProgress.toFixed(1)}%</b> ngân sách
                          </span>
                          {isOverBudget && (
                            <span className={styles.overWarning}>Vượt {formatVnd(totalCost - plannedBudget)}</span>
                          )}
                        </div>
                      </div>
                    )}

                    <div className={styles.statsList}>
                      {plannedBudget > 0 && (
                        <div className={styles.row}>
                          <span>🎯 Ngân sách dự kiến</span>
                          <b style={{ color: "#0ea5e9" }}>{formatVnd(plannedBudget)}</b>
                        </div>
                      )}

                      {[
                        { label: lodging ? `Lưu trú (${lodging.nights} đêm × ${lodging.rooms} phòng)` : "Lưu trú", amount: buckets.lodging, icon: <House size={16} />, color: "#8b5cf6" },
                        { label: "Ăn uống", amount: buckets.food, icon: <ForkKnife size={16} />, color: "#f59e0b" },
                        { label: "Tham quan & hoạt động", amount: buckets.activities, icon: <Ticket size={16} />, color: "#ec4899" },
                      ].map((cat) => {
                        const percentage = totalCost > 0 ? (cat.amount / totalCost) * 100 : 0;
                        return (
                          <div key={cat.label} className={styles.categoryRow}>
                            <div className={styles.catInfo}>
                              <div className={styles.catLabel}>
                                <span className={styles.catIcon} style={{ background: `${cat.color}15`, color: cat.color }}>
                                  {cat.icon}
                                </span>
                                <span className={styles.catName}>{cat.label}</span>
                              </div>
                              <b className={styles.catValue}>{cat.amount > 0 ? formatVnd(cat.amount) : "Chưa có giá"}</b>
                            </div>
                            <div className={styles.catProgressTrack}>
                              <div className={styles.catProgressBar} style={{ width: `${percentage}%`, background: cat.color }}></div>
                            </div>
                          </div>
                        );
                      })}

                      <div className={styles.divider}></div>
                      <div className={styles.totalRow}>
                        <div className={styles.totalInfo}>
                          <span className={styles.totalLabel}>Tổng cộng hiện tại</span>
                          <span className={styles.totalPoints}>({points.length} địa điểm{lodging ? " + chỗ ở" : ""})</span>
                        </div>
                        <b style={{ color: isOverBudget ? "#ef4444" : "#10b981" }}>{formatVnd(totalCost)}</b>
                      </div>
                      {meta.travelers > 1 && totalCost > 0 && (
                        <div className={styles.row}>
                          <span>👥 Mỗi người ({meta.travelers} khách)</span>
                          <b>{formatVnd(Math.ceil(totalCost / meta.travelers))}</b>
                        </div>
                      )}
                      <div className={styles.divider}></div>
                      <button
                        type="button"
                        onClick={handleReview}
                        disabled={isReviewing}
                        title="Nhờ AI đánh giá ngân sách từ dữ liệu thật"
                        style={{
                          width: "100%",
                          marginTop: 8,
                          padding: "10px 12px",
                          borderRadius: 12,
                          border: "1px solid #0ea5e9",
                          background: "#0ea5e9",
                          color: "#fff",
                          fontWeight: 800,
                          cursor: isReviewing ? "not-allowed" : "pointer",
                        }}
                      >
                        {isReviewing ? "AI đang đánh giá..." : "Nhờ AI đánh giá ngân sách"}
                      </button>
                      {budgetReview && (
                        <div
                          style={{
                            marginTop: 12,
                            padding: 12,
                            borderRadius: 12,
                            background: "var(--bg-card, #f8fafc)",
                            color: "var(--text-main, #0f172a)",
                            border: "1px solid var(--border-color, #e2e8f0)",
                            fontSize: 13,
                            lineHeight: 1.6,
                          }}
                        >
                          <div>
                            <b>Độ chính xác giá:</b> {budgetReview.accuracyPct}% ({budgetReview.knownCount}/{budgetReview.knownCount + budgetReview.unknownCount} mục có giá)
                          </div>
                          <div>
                            <b>Tỉ lệ:</b> Lưu trú {budgetReview.breakdown.accommodationPct}% • Ăn uống {budgetReview.breakdown.foodPct}% • Hoạt động {budgetReview.breakdown.activitiesPct}%
                          </div>
                          <div>
                            <b>Dự phòng:</b> +{budgetReview.contingencyPct}% ({formatVnd(budgetReview.contingencyMinor)}) → Tổng kèm dự phòng {formatVnd(budgetReview.withBufferMinor)}
                          </div>
                          {budgetReview.overBudget && (
                            <div style={{ color: "#ef4444", fontWeight: 700 }}>Vượt ngân sách — nên đổi chỗ ở/món đắt bằng gợi ý thay thế.</div>
                          )}
                          {budgetReview.advice.map((a, i) => (
                            <div key={i}>• {a}</div>
                          ))}
                          {budgetReview.aiAdvice && budgetReview.aiAdvice.length > 0 && (
                            <div style={{ marginTop: 6, padding: "8px 10px", borderRadius: 10, background: "rgba(124,58,237,0.06)", border: "1px solid rgba(124,58,237,0.18)" }}>
                              <b style={{ color: "#6d28d9" }}>✨ Gợi ý từ AI</b>
                              {budgetReview.aiAdvice.map((a, i) => (
                                <div key={i}>• {a}</div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </DndContext>
      </div>

      <div className={`${styles.footerActions} ${showFooter ? styles.footerVisible : styles.footerHidden}`}>
        <button
          type="button"
          className={`${styles.btnPreview} ${isPreviewing ? styles.active : ""}`}
          onClick={onTogglePreview}
          title={isPreviewing ? "Dừng xem trước lộ trình" : "Xem trước lộ trình tự động"}
        >
          {isPreviewing ? (
            <>
              <StopCircle size={22} weight="bold" /> Dừng phát
            </>
          ) : (
            <>
              <PlayCircle size={22} weight="fill" /> Xem trước
            </>
          )}
        </button>

        <button
          type="button"
          className={`${styles.btnAdd} ${showNearby ? styles.active : ""}`}
          onClick={onOpenAddModal}
          title="Thêm địa điểm, quán ăn hoặc chỗ ở"
        >
          <PlusCircle size={22} weight="bold" /> Thêm mới
        </button>

        <button type="button" className={styles.btnMagic} onClick={onOptimize} disabled={isLoading} title="Sắp xếp lại ngày đang xem theo đường đi gần nhất">
          <MagicWand size={22} weight="fill" /> Tối ưu
        </button>

        <div className={styles.publishWrapper}>
          {isDirty && !isSaving && (
            <div className={styles.optimizeHint}>
              <span>{hasOptimized ? "✨ Đã tối ưu — hãy lưu" : "Có thay đổi chưa lưu"}</span>
            </div>
          )}
          <button
            type="button"
            className={`${styles.btnPublish} ${isDirty ? styles.btnPulse : ""}`}
            onClick={handleSaveClick}
            disabled={isSaving || (isSaved && !isDirty)}
            title={isSaved && !isDirty ? "Lịch trình đã được lưu" : "Lưu lịch trình vào tài khoản"}
          >
            {isSaving ? (
              <div className={styles.spinner}></div>
            ) : isSaved && !isDirty ? (
              <>
                <CheckCircle size={22} weight="fill" /> ĐÃ LƯU
              </>
            ) : (
              <>
                <RocketLaunch size={22} weight="fill" /> LƯU
              </>
            )}
          </button>
        </div>

        {isSaved && !isDirty && meta.status !== "PUBLISHED" && (
          <button type="button" className={styles.btnPreview} onClick={onShare} title="Chia sẻ lịch trình lên cộng đồng (qua kiểm duyệt)">
            <ShareNetwork size={22} weight="fill" /> Chia sẻ
          </button>
        )}

        <button type="button" className={styles.btnCloseFooter} onClick={() => setShowFooter(false)} title="Ẩn thanh công cụ">
          <X size={18} weight="bold" />
        </button>
      </div>

      {!showFooter && (
        <button className={styles.footerTrigger} onClick={() => setShowFooter(true)} title="Hiện thanh công cụ">
          <DotsThreeOutlineVertical size={24} weight="fill" />
        </button>
      )}
    </aside>
  );
};

export default ItinerarySidebar;
