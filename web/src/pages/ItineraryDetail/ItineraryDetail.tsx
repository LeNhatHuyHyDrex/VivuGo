import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, useLocation, useParams } from 'react-router-dom';
import styles from './ItineraryDetail.module.scss';
import ItinerarySidebar from './Components/ItinerarySidebar/ItinerarySidebar';
import ItineraryMap from './Components/ItineraryMap/ItineraryMap';
import AddSpotModal from './Components/AddSpotModal/AddSpotModal';
import LodgingSwapModal from './Components/LodgingSwapModal/LodgingSwapModal';
import { toast } from 'react-toastify';
import {
  getTravelMetrics,
  createTrip,
  customizeTrip,
  getTripById,
  markTripPlanned,
  getRoutePolyline,
  getDailyRoutePolyline,
  publishItinerary,
  reverseGeocode,
} from '../../services/itineraryService';
import type { ReplacementCandidate } from '../../services/planToolService';
import PlaceDetailPanel from './Components/PlaceDetailPanel/PlaceDetailPanel';
import NavigationModal from './Components/NavigationModal/NavigationModal';
import EditSpotModal from './Components/EditSpotModal/EditSpotModal';
import { CaretRight, Compass, X } from '@phosphor-icons/react';
import AOS from 'aos';
import 'aos/dist/aos.css';
import { type ItineraryState, type LodgingStay, type RoutePoint, type TripMeta } from './types';
import {
  buildTripPayload,
  dateOfDay,
  distanceMeters,
  hasRealCoords,
  optimizeDay,
  planToState,
  resolveOverlaps,
  toRouteType,
  totalTripCost,
  tripToState,
} from './itineraryModel';
import Navbar from '../../components/Layout/Navbar/Navbar';
import { useSession } from '../../context/SessionContext';
import { isPreciseLocation, useUserLocation } from '../../hooks/useUserLocation';
import { apiErrorMessage } from '../../utils/apiError';
import { bookingForLodging, listMyBookings, type MyBooking } from '../../services/bookingService';

const EMPTY_META: TripMeta = {
  title: 'Lộ trình khám phá',
  destination: '',
  startDate: new Date().toISOString().slice(0, 10),
  dayCount: 1,
  travelers: 1,
  budget: 0,
  status: 'DRAFT',
  dayThemes: {},
  dayWhy: {},
  dayWeather: {},
  warnings: [],
};

const toMinutes = (time: string): number => {
  const [h, m] = String(time).split(':').map(Number);
  return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : 9 * 60;
};
const toClock = (minutes: number): string => {
  const clamped = Math.max(0, Math.min(Math.round(minutes), 23 * 60 + 59));
  return `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(2, '0')}`;
};

const ItineraryDetail: React.FC = () => {
  const [points, setPoints] = useState<RoutePoint[]>([]);
  const [lodging, setLodging] = useState<LodgingStay | null>(null);
  const [meta, setMeta] = useState<TripMeta>(EMPTY_META);
  const [tripId, setTripId] = useState<string | null>(null);
  const [activePointId, setActivePointId] = useState<string | null>(null);
  const [lodgingActive, setLodgingActive] = useState(false);
  const [detailPointId, setDetailPointId] = useState<string | null>(null);
  const [dayRouteCoords, setDayRouteCoords] = useState<[number, number][]>([]);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [previewPoint, setPreviewPoint] = useState<Partial<RoutePoint> | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [hasOptimized, setHasOptimized] = useState(false);
  const [editingPoint, setEditingPoint] = useState<RoutePoint | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isLodgingModalOpen, setIsLodgingModalOpen] = useState(false);
  const [metrics, setMetrics] = useState<
    Record<string, { distance: string; duration: number; note?: 'same-place' | 'unknown-coords' }>
  >({});
  const metricsRef = useRef(metrics);
  metricsRef.current = metrics;
  const [nearbyPlaces] = useState<any[]>([]);
  const [selectedNearbyPlace, setSelectedNearbyPlace] = useState<any | null>(null);
  const [contextualServices, setContextualServices] = useState<any[]>([]);

  const [isNavOpen, setIsNavOpen] = useState(false);
  const [navDestination, setNavDestination] = useState<{ lat: number; lng: number; name: string } | null>(null);
  const [navRoute, setNavRoute] = useState<[number, number][] | null>(null);
  const [isNavigating, setIsNavigating] = useState(false);
  const [isDirty, setIsDirty] = useState(false);

  const [activeDay, setActiveDay] = useState(1);
  const [isMapExpanded, setIsMapExpanded] = useState(false);
  const [showNearby, setShowNearby] = useState(false);
  const [dayBanner, setDayBanner] = useState<string | null>(null);
  const [bookings, setBookings] = useState<MyBooking[]>([]);

  const navigate = useNavigate();
  const location = useLocation();
  const { id } = useParams();
  const { status: sessionStatus } = useSession();
  const { location: userLocation } = useUserLocation();
  const preciseUser = isPreciseLocation(userLocation) ? userLocation : null;
  const planFromState = location.state?.itineraryData;
  const isDraftRoute = !id || id === 'ai-generated';
  /** Trip id we just created/loaded ourselves — navigating to it must not refetch and flash. */
  const loadedIdRef = useRef<string | null>(null);

  const apply = useCallback((state: ItineraryState) => {
    setPoints(state.points);
    setLodging(state.lodging);
    setMeta(state.meta);
    setActiveDay(1);
    setActivePointId(null);
    setDetailPointId(null);
    setMetrics({});
  }, []);

  useEffect(() => {
    AOS.init({ duration: 800, once: true });
  }, []);

  // ─── Load: saved trip from the server, or the fresh plan handed over by the Planner ───
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      if (!isDraftRoute) {
        if (loadedIdRef.current === id) return;
        setIsLoading(true);
        try {
          const trip = await getTripById(id as string);
          if (cancelled) return;
          apply(tripToState(trip));
          setTripId(trip.id);
          loadedIdRef.current = trip.id;
          setIsDirty(false);
        } catch (e) {
          if (cancelled) return;
          toast.error(apiErrorMessage(e, 'Không mở được lịch trình này.'));
          navigate('/dashboard', { replace: true });
        } finally {
          if (!cancelled) setIsLoading(false);
        }
        return;
      }
      if (planFromState && planFromState.version === 1 && Array.isArray(planFromState.days)) {
        apply(planToState(planFromState));
        setTripId(null);
        loadedIdRef.current = null;
        // An unsaved plan lives only in this tab: warn before it is lost.
        setIsDirty(true);
        setIsLoading(false);
        return;
      }
      // Reload of /itinerary-detail/ai-generated: the in-memory plan is gone.
      setIsLoading(false);
      toast.info('Phiên lập kế hoạch đã hết hạn, hãy tạo lại lịch trình.');
      navigate('/planner', { replace: true });
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [id, isDraftRoute, planFromState, apply, navigate]);

  // Real booking state of the lodging (only partners can be booked, so this is usually empty).
  useEffect(() => {
    if (!tripId || !lodging?.canBook) return;
    let cancelled = false;
    listMyBookings()
      .then((list) => !cancelled && setBookings(list))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [tripId, lodging?.canBook]);

  useEffect(() => {
    if (sessionStatus === 'unauthenticated' && isDraftRoute) {
      toast.warning('Vui lòng đăng nhập để sử dụng tính năng này!');
      navigate('/auth', { state: { from: `${window.location.pathname}${window.location.search}` } });
    }
  }, [navigate, isDraftRoute, sessionStatus]);

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = 'Bạn có thay đổi chưa lưu. Bạn có chắc chắn muốn rời đi?';
        return e.returnValue;
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  // ─── Travel metrics between consecutive stops of the same day ───
  useEffect(() => {
    const sameSpot = (a: RoutePoint, b: RoutePoint) => {
      const d = distanceMeters(a, b);
      return d !== null && d < 25;
    };
    const run = async () => {
      const byDay = new Map<number, RoutePoint[]>();
      for (const p of points) byDay.set(p.day || 1, [...(byDay.get(p.day || 1) ?? []), p]);
      const seeded: Record<string, { distance: string; duration: number; note?: 'same-place' | 'unknown-coords' }> = {};
      const pairs: Array<{ key: string; p1: RoutePoint; p2: RoutePoint }> = [];
      for (const list of byDay.values()) {
        for (let i = 0; i < list.length - 1; i++) {
          const key = `${list[i].id}-${list[i + 1].id}`;
          if (metricsRef.current[key]) continue;
          const next = list[i + 1];
          if (typeof next.travelMeters === 'number' && typeof next.travelMinutes === 'number') {
            // Planned by the backend scheduler: show it immediately, no network needed.
            seeded[key] = { distance: (next.travelMeters / 1000).toFixed(1), duration: next.travelMinutes };
          } else pairs.push({ key, p1: list[i], p2: next });
        }
      }
      const settled = await Promise.all(
        pairs.map(async ({ key, p1, p2 }) => {
          if (!hasRealCoords(p1) || !hasRealCoords(p2)) {
            return { key, metric: { distance: '', duration: 0, note: 'unknown-coords' as const } };
          }
          if (sameSpot(p1, p2)) {
            return { key, metric: { distance: '0.0', duration: 0, note: 'same-place' as const } };
          }
          try {
            const res = await getTravelMetrics({ lat: p1.lat, lng: p1.lng }, { lat: p2.lat, lng: p2.lng });
            return { key, metric: { ...res } };
          } catch {
            return { key, metric: { distance: '', duration: 0, note: 'unknown-coords' as const } };
          }
        }),
      );
      setMetrics((current) => {
        const next = { ...current, ...seeded };
        for (const { key, metric } of settled) if (!next[key]) next[key] = metric;
        return next;
      });
    };
    if (points.length > 1) void run();
  }, [points]);

  // ─── Day route polyline: lodging -> stops -> lodging ───
  useEffect(() => {
    const day = points.filter((p) => (p.day || 1) === activeDay && hasRealCoords(p));
    const chain = [
      ...(hasRealCoords(lodging) ? [{ lat: lodging!.lat as number, lng: lodging!.lng as number }] : []),
      ...day.map((p) => ({ lat: p.lat, lng: p.lng })),
      ...(hasRealCoords(lodging) && day.length > 0 ? [{ lat: lodging!.lat as number, lng: lodging!.lng as number }] : []),
    ];
    if (chain.length < 2) {
      setDayRouteCoords([]);
      return;
    }
    let cancelled = false;
    const fallback = chain.map((p) => [p.lat, p.lng] as [number, number]);
    getDailyRoutePolyline(chain)
      .then((coords) => !cancelled && setDayRouteCoords(coords && coords.length > 0 ? coords : fallback))
      .catch(() => !cancelled && setDayRouteCoords(fallback));
    return () => {
      cancelled = true;
    };
  }, [points, activeDay, lodging]);

  // ─── Preview playback: walk every stop in order, switching the visible day first ───
  useEffect(() => {
    if (!isPreviewing) return;
    const steps = [...points]
      .filter((p) => hasRealCoords(p))
      .sort((a, b) => (a.day || 1) - (b.day || 1) || a.time.localeCompare(b.time));
    if (steps.length === 0) {
      setIsPreviewing(false);
      return;
    }
    let cancelled = false;
    const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
    const run = async () => {
      let shownDay = 0;
      for (const step of steps) {
        if (cancelled) return;
        const day = step.day || 1;
        if (day !== shownDay) {
          shownDay = day;
          // Show the day first so its numbered markers exist before the camera arrives.
          setActiveDay(day);
          setActivePointId(null);
          setDayBanner(`Ngày ${day} · ${dateOfDay(meta.startDate, day).split('-').reverse().slice(0, 2).join('/')}`);
          await wait(1600);
          if (cancelled) return;
        }
        setActivePointId(step.id);
        await wait(2800);
      }
      if (!cancelled) {
        setActivePointId(null);
        setIsPreviewing(false);
      }
    };
    void run();
    return () => {
      cancelled = true;
      setDayBanner(null);
    };
    // Playback restarts only when started/stopped, not on every point edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPreviewing]);

  // ─── Editing ───
  const markDirty = () => setIsDirty(true);

  const handleOptimize = () => {
    const dayPoints = points.filter((p) => (p.day || 1) === activeDay);
    if (dayPoints.length < 2) {
      toast.info('Ngày này cần ít nhất 2 địa điểm để tối ưu.');
      return;
    }
    setIsOptimizing(true);
    try {
      // Deterministic re-plan: nearest-first from the lodging, meals in meal windows,
      // realistic travel between stops. Nothing is invented.
      setPoints(optimizeDay(points, activeDay, lodging, activeDay === 1));
      setHasOptimized(true);
      markDirty();
      toast.success(`Đã sắp xếp lại Ngày ${activeDay} theo đường đi gần nhất. Nhấn LƯU để giữ thay đổi.`);
    } finally {
      setIsOptimizing(false);
    }
  };

  const handleAddSpot = (newPoint: Omit<RoutePoint, 'id'>) => {
    // A hotel added by hand becomes THE lodging of the trip, never a daily row.
    if (newPoint.type === 'hotel') {
      const nights = lodging?.nights ?? Math.max(meta.dayCount - 1, 1);
      const rooms = lodging?.rooms ?? Math.max(1, Math.ceil(meta.travelers / 2));
      const perNight = Math.trunc(Number(newPoint.estimatedCost) || 0);
      setLodging({
        entityId: newPoint.entityId !== undefined ? String(newPoint.entityId) : undefined,
        slug: newPoint.slug,
        name: newPoint.name,
        address: newPoint.address || '',
        city: newPoint.city || meta.destination || undefined,
        lat: hasRealCoords(newPoint) ? newPoint.lat : undefined,
        lng: hasRealCoords(newPoint) ? newPoint.lng : undefined,
        imageUrl: newPoint.imageUrl || undefined,
        rating: newPoint.rating || undefined,
        nights,
        rooms,
        checkInDate: lodging?.checkInDate ?? meta.startDate,
        checkOutDate: lodging?.checkOutDate ?? dateOfDay(meta.startDate, nights + 1),
        pricePerNight: perNight,
        total: perNight * nights * rooms,
        costSource: perNight > 0 ? 'MANUAL' : 'UNKNOWN',
        costNote: perNight > 0 ? undefined : 'Chưa có giá',
        isPartner: false,
        canBook: false,
      });
      markDirty();
      setIsModalOpen(false);
      setPreviewPoint(null);
      toast.success(`Đã đặt "${newPoint.name}" làm chỗ ở cho cả chuyến.`);
      return;
    }
    const cost = Math.trunc(Number(newPoint.estimatedCost) || 0);
    const point: RoutePoint = {
      ...newPoint,
      id: `manual-${Math.random().toString(36).slice(2, 11)}`,
      day: newPoint.day || activeDay,
      estimatedCost: cost,
      costSource: cost > 0 ? 'MANUAL' : 'UNKNOWN',
    };
    setPoints(resolveOverlaps([...points, point]));
    markDirty();
    setActivePointId(point.id);
    setDetailPointId(null);
    setPreviewPoint(null);
    setSelectedNearbyPlace(null);
    setContextualServices([]);
  };

  const handleDeleteSpot = (pointId: string) => {
    setPoints(points.filter((p) => p.id !== pointId));
    markDirty();
    if (activePointId === pointId) setActivePointId(null);
    if (detailPointId === pointId) setDetailPointId(null);
    toast.info('Đã xóa địa điểm khỏi lịch trình.');
  };

  const handleEditSpot = (point: RoutePoint) => {
    setEditingPoint(point);
    setIsEditModalOpen(true);
  };

  const handleSaveEdit = (updated: RoutePoint) => {
    const cost = Math.trunc(Number(updated.estimatedCost) || 0);
    const previous = points.find((p) => p.id === updated.id);
    const priceTouched = !previous || Math.trunc(Number(previous.estimatedCost) || 0) !== cost;
    const next: RoutePoint = priceTouched
      ? { ...updated, estimatedCost: cost, costSource: cost > 0 ? 'MANUAL' : 'UNKNOWN', costNote: cost > 0 ? undefined : 'Chưa có giá' }
      : updated;
    setPoints(resolveOverlaps(points.map((p) => (p.id === next.id ? next : p))));
    markDirty();
    toast.success('Đã cập nhật địa điểm.');
  };

  const handleReplaceSpot = (current: RoutePoint, next: ReplacementCandidate) => {
    const known = next.costSource === 'VND_CATALOG';
    const unit = Math.trunc(Number(next.estimatedCostMinor) || 0);
    const updated: RoutePoint = {
      ...current,
      entityId: next.entityId,
      name: next.title,
      type: toRouteType(next.type),
      address: next.address || current.address,
      city: next.city || current.city,
      lat: typeof next.lat === 'number' ? next.lat : 0,
      lng: typeof next.lng === 'number' ? next.lng : 0,
      imageUrl: next.imageUrl || '',
      rating: next.rating ?? undefined,
      slug: next.slug,
      unitCost: known ? unit : undefined,
      quantity: known ? meta.travelers : undefined,
      estimatedCost: known ? unit * meta.travelers : 0,
      costSource: known ? 'VND_CATALOG' : 'UNKNOWN',
      costNote: known ? undefined : next.costNote || 'Chưa có giá',
      travelMinutes: undefined,
      travelMeters: undefined,
    };
    setPoints(resolveOverlaps(points.map((p) => (p.id === current.id ? updated : p))));
    markDirty();
    toast.success(`Đã đổi sang "${next.title}", giữ nguyên khung giờ.`);
  };

  const handlePriceChange = (updated: RoutePoint) => {
    setPoints(points.map((p) => (p.id === updated.id ? updated : p)));
    markDirty();
  };

  const handleReorder = (reordered: RoutePoint[]) => {
    // Keep each day's time slots in order: the new sequence takes the old slots.
    const days = [...new Set(reordered.map((p) => p.day || 1))];
    let next = reordered;
    for (const day of days) {
      const before = points.filter((p) => (p.day || 1) === day);
      const after = reordered.filter((p) => (p.day || 1) === day);
      if (before.length !== after.length || before.every((p, i) => p.id === after[i].id)) continue;
      const slots = before.map((p) => p.time).sort();
      const retimed = new Map(
        after.map((p, i) => {
          const start = toMinutes(slots[i]);
          const duration = p.durationMinutes || (p.endTime ? Math.max(toMinutes(p.endTime) - toMinutes(p.time), 15) : 90);
          return [p.id, { ...p, time: toClock(start), endTime: toClock(start + duration), durationMinutes: duration }] as const;
        }),
      );
      next = next.map((p) => retimed.get(p.id) ?? p);
    }
    setPoints(resolveOverlaps(next));
    markDirty();
  };

  const handleMapClick = async (lat: number, lng: number) => {
    toast.info('Đang lấy thông tin địa điểm...', { autoClose: 1000 });
    const placeData = await reverseGeocode(lat, lng);
    setPreviewPoint(
      placeData
        ? { name: placeData.name, address: placeData.address, lat, lng, type: 'other' }
        : { lat, lng, name: 'Địa điểm mới', type: 'other' },
    );
    setIsModalOpen(true);
  };
  void handleMapClick;

  // ─── Lodging ───
  const handleSwapLodging = (c: ReplacementCandidate) => {
    if (!lodging) return;
    const perNight = Math.trunc(Number(c.estimatedCostMinor) || 0);
    setLodging({
      ...lodging,
      entityId: c.entityId,
      slug: c.slug,
      name: c.title,
      address: c.address,
      city: c.city || lodging.city,
      lat: typeof c.lat === 'number' ? c.lat : undefined,
      lng: typeof c.lng === 'number' ? c.lng : undefined,
      imageUrl: c.imageUrl || undefined,
      rating: c.rating ?? undefined,
      pricePerNight: perNight,
      total: perNight * lodging.nights * lodging.rooms,
      costSource: c.costSource === 'VND_CATALOG' ? 'VND_CATALOG' : 'UNKNOWN',
      costNote: c.costSource === 'VND_CATALOG' ? undefined : c.costNote || 'Chưa có giá',
      isPartner: c.isPartner === true,
      canBook: c.canBook === true,
    });
    // Every leg from/to the lodging changed.
    setMetrics({});
    markDirty();
    setIsLodgingModalOpen(false);
    toast.success(`Đã đổi chỗ ở sang "${c.title}" cho cả chuyến.`);
  };

  const handleLodgingPrice = (pricePerNight: number) => {
    if (!lodging) return;
    setLodging({
      ...lodging,
      pricePerNight,
      total: pricePerNight * lodging.nights * lodging.rooms,
      costSource: 'MANUAL',
      costNote: undefined,
    });
    markDirty();
  };

  const handleBookLodging = () => {
    if (!lodging?.slug) {
      toast.info('Chỗ ở này chưa có trang chi tiết để đặt phòng.');
      return;
    }
    const q = new URLSearchParams({
      checkIn: lodging.checkInDate,
      checkOut: lodging.checkOutDate,
      guests: String(meta.travelers),
      rooms: String(lodging.rooms),
    });
    navigate(`/catalog/${lodging.slug}?${q.toString()}`);
  };

  // ─── Save / share ───
  const handleSave = async () => {
    if (points.length === 0 && !lodging) {
      toast.warning('Chưa có gì để lưu.');
      return;
    }
    setIsSaving(true);
    try {
      const payload = buildTripPayload({ points, lodging, meta });
      let trip;
      if (tripId) {
        trip = (await customizeTrip(tripId, payload)).data?.data;
      } else {
        trip = (await createTrip(payload)).data?.data;
        if (trip?.id) await markTripPlanned(trip.id);
      }
      if (!trip?.id) throw new Error('Máy chủ không trả về lịch trình đã lưu.');
      // Re-render from what the server really stored (ids, images, prices round-trip).
      loadedIdRef.current = trip.id;
      apply(tripToState(trip));
      setTripId(trip.id);
      setIsDirty(false);
      setHasOptimized(false);
      const total = totalTripCost(tripToState(trip));
      toast.success('Đã lưu lịch trình vào tài khoản của bạn!');
      if (meta.budget > 0 && total > meta.budget) {
        toast.warning(`Tổng chi phí ước tính vượt ngân sách ${(total - meta.budget).toLocaleString('vi-VN')}đ — bạn có thể đổi chỗ ở hoặc bỏ bớt mục đắt.`);
      }
      if (!tripId) navigate(`/itinerary-detail/${trip.id}`, { replace: true });
    } catch (e) {
      console.error('Lỗi khi lưu lịch trình:', e);
      toast.error(apiErrorMessage(e, 'Không lưu được lịch trình.'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleShare = async () => {
    if (!tripId) {
      toast.info('Hãy lưu lịch trình trước khi chia sẻ.');
      return;
    }
    if (isDirty) {
      toast.info('Hãy lưu các thay đổi trước khi chia sẻ.');
      return;
    }
    try {
      await publishItinerary(tripId, 'PUBLIC');
      setMeta((m) => ({ ...m, status: 'PUBLISHED' }));
      toast.success('Đã gửi lịch trình lên cộng đồng, đang chờ kiểm duyệt.');
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Không chia sẻ được lịch trình.'));
    }
  };

  // ─── Navigation ───
  const handleOpenNavigation = async (lat: number, lng: number, name: string) => {
    if (!hasRealCoords({ lat, lng })) {
      toast.info('Địa điểm này chưa có tọa độ nên chưa chỉ đường được.');
      return;
    }
    setNavDestination({ lat, lng, name });
    if (preciseUser) {
      setIsNavigating(true);
      const route = await getRoutePolyline(preciseUser, { lat, lng });
      if (route) setNavRoute(route);
      else {
        setIsNavigating(false);
        setIsNavOpen(true);
      }
      return;
    }
    if (userLocation) {
      toast.info(
        `Định vị của trình duyệt chỉ gần đúng (±${Math.round(userLocation.accuracy / 100) / 10} km) nên không dùng để dẫn đường — đã mở Google Maps.`,
        { autoClose: 6000 },
      );
    }
    setIsNavOpen(true);
  };

  const addNearbyAsPreview = (place: any) => {
    setPreviewPoint({
      name: place.name || place.serviceName,
      lat: Number(place.latitude) || (place.location && parseFloat(place.location.split(',')[0])) || 0,
      lng: Number(place.longitude) || (place.location && parseFloat(place.location.split(',')[1])) || 0,
      address: place.addressDetailed || place.location || place.address,
      imageUrl: place.imageUrl,
      estimatedCost: place.averagePrice || 0,
      type: (place.serviceType || 'attraction').toLowerCase() as RoutePoint['type'],
      entityId: place.id || place.attractionId || place.hotelId || place.restaurantId,
      description: place.description || '',
      rating: place.rating || 0,
    });
    setIsModalOpen(true);
  };

  const mapLodging = hasRealCoords(lodging) ? lodging : null;

  return (
    <div className={styles.detailPageContainer}>
      <Navbar />
      {(isOptimizing || isLoading) && (
        <div className={styles.optimizingOverlay}>
          <div className={styles.loaderContent}>
            <h2>{isLoading ? 'Đang tải lịch trình...' : 'AI đang sắp xếp & tối ưu lại lộ trình...'}</h2>
            <div className={styles.progressBar}>
              <div className={styles.progressInner}></div>
            </div>
          </div>
        </div>
      )}

      {isNavigating && (
        <div className={styles.navStatusFloating}>
          <div className={styles.navInfo}>
            <Compass size={22} weight="fill" />
            <span>
              Đang dẫn đường đến <b>{navDestination?.name}</b>
            </span>
          </div>
          <button
            className={styles.stopNavBtn}
            onClick={() => {
              setIsNavigating(false);
              setNavRoute(null);
            }}
          >
            <X size={16} weight="bold" />
            <span>Dừng</span>
          </button>
        </div>
      )}

      <div className={styles.splitViewContainer}>
        {!isMapExpanded && (
          <ItinerarySidebar
            points={points}
            lodging={lodging}
            lodgingBooking={bookingForLodging(bookings, lodging)}
            meta={meta}
            isSaved={!!tripId}
            isDirty={isDirty}
            activePointId={activePointId}
            lodgingActive={lodgingActive}
            onPointClick={(pid) => {
              setLodgingActive(false);
              if (activePointId === pid) {
                setActivePointId(null);
                setDetailPointId(null);
              } else {
                setActivePointId(pid);
                setDetailPointId(null);
              }
            }}
            onFocusLodging={() => {
              setActivePointId(null);
              setDetailPointId(null);
              setLodgingActive((v) => !v);
            }}
            isPreviewing={isPreviewing}
            onTogglePreview={() => setIsPreviewing(!isPreviewing)}
            onOpenAddModal={() => {
              setActivePointId(null);
              setDetailPointId(null);
              setIsModalOpen(true);
            }}
            onOptimize={handleOptimize}
            metrics={metrics}
            activeDay={activeDay}
            setActiveDay={setActiveDay}
            onOpenNavigation={handleOpenNavigation}
            isMapExpanded={isMapExpanded}
            onToggleMap={() => setIsMapExpanded(!isMapExpanded)}
            onSave={handleSave}
            onShare={handleShare}
            isSaving={isSaving}
            isLoading={isLoading}
            onDeleteSpot={handleDeleteSpot}
            onEditSpot={handleEditSpot}
            onReplaceSpot={handleReplaceSpot}
            onPriceChange={handlePriceChange}
            onReorder={handleReorder}
            onSwapLodging={() => setIsLodgingModalOpen(true)}
            onBookLodging={handleBookLodging}
            onLodgingPriceChange={handleLodgingPrice}
            hasOptimized={hasOptimized}
            showNearby={showNearby}
          />
        )}

        <div className={`${styles.mapWrapper} ${isMapExpanded ? styles.mapExpanded : ''}`}>
          {isMapExpanded && (
            <button className={styles.showSidebarBtn} onClick={() => setIsMapExpanded(false)} title="Hiện Sidebar">
              <CaretRight size={20} weight="bold" />
            </button>
          )}
          {dayBanner && (
            <div
              key={dayBanner}
              style={{
                position: 'absolute',
                top: 18,
                left: '50%',
                transform: 'translateX(-50%)',
                zIndex: 1200,
                padding: '10px 22px',
                borderRadius: 999,
                background: 'linear-gradient(135deg,#0ea5e9,#8b5cf6)',
                color: '#fff',
                fontWeight: 900,
                fontSize: 16,
                boxShadow: '0 10px 30px rgba(14,165,233,.4)',
                pointerEvents: 'none',
              }}
            >
              {dayBanner}
            </div>
          )}
          <ItineraryMap
            points={points}
            lodging={mapLodging}
            lodgingActive={lodgingActive}
            activePointId={activePointId}
            onPointClick={(pid) => {
              setLodgingActive(false);
              if (activePointId === pid) {
                setActivePointId(null);
                setDetailPointId(null);
              } else {
                setActivePointId(pid);
                setDetailPointId(pid);
              }
            }}
            isPreviewing={isPreviewing}
            previewPoint={previewPoint}
            onOpenNavigation={handleOpenNavigation}
            activeDay={activeDay}
            dayRouteCoords={dayRouteCoords}
            userLocation={userLocation}
            navRoute={navRoute}
            isMapExpanded={isMapExpanded}
            nearbyPlaces={nearbyPlaces}
            showNearby={showNearby}
            onToggleNearby={() => {
              const newState = !showNearby;
              setShowNearby(newState);
              if (!newState) {
                setSelectedNearbyPlace(null);
                setContextualServices([]);
              }
            }}
            onOpenSearch={() => setIsModalOpen(true)}
            selectedNearby={selectedNearbyPlace}
            contextualServices={contextualServices}
            onSelectNearby={(place) => setSelectedNearbyPlace(place)}
            onAddNearby={addNearbyAsPreview}
          />
        </div>

        {isModalOpen && (
          <AddSpotModal
            onClose={() => setIsModalOpen(false)}
            onAdd={handleAddSpot}
            onPreviewSpot={setPreviewPoint}
            maxDays={meta.dayCount}
            currentDay={activeDay}
            initialData={previewPoint}
            parentPoint={points.find((p) => p.id === activePointId) || null}
          />
        )}

        {isEditModalOpen && editingPoint && (
          <EditSpotModal
            point={editingPoint}
            onClose={() => setIsEditModalOpen(false)}
            onSave={handleSaveEdit}
            maxDays={meta.dayCount}
          />
        )}

        {isLodgingModalOpen && lodging && (
          <LodgingSwapModal
            current={lodging}
            budget={meta.budget}
            onClose={() => setIsLodgingModalOpen(false)}
            onPick={handleSwapLodging}
          />
        )}

        <PlaceDetailPanel
          pointId={detailPointId}
          points={points}
          onClose={() => setDetailPointId(null)}
          onOpenNavigation={handleOpenNavigation}
          userLocation={preciseUser}
          isSidebarCollapsed={isMapExpanded}
          onAddNearby={addNearbyAsPreview}
        />

        {isNavOpen && navDestination && (
          <NavigationModal
            onClose={() => setIsNavOpen(false)}
            destination={navDestination}
            userLocation={preciseUser ? `${preciseUser.lat},${preciseUser.lng}` : null}
          />
        )}
      </div>
    </div>
  );
};

export default ItineraryDetail;
