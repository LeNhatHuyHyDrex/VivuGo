import { isService, popularity } from "../../../utils/places";
import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import type { RootState } from "../../../redux/store";
import type { UserState } from "../../../redux/slices/userSlice";
import type { SavedTrip } from "../../../services/profileService";
import * as itineraryService from "../../../services/itineraryService";
import {
  cityForExploreProvince,
  fetchExploreCatalogPage, fetchAllPlaces,
  type ExploreCatalogItem,
} from "../../../services/exploreCatalogService";

const ITEMS_PER_PAGE = 9;

type ExploreCategory = "all" | "pin" | "bed" | "food" | "service";

const CITY_LABELS: Record<string, string> = {
  "1": "Huế",
  "2": "Đà Nẵng",
  "3": "Quảng Nam",
  "4": "Đà Lạt",
};

const semanticMatches = (item: ExploreCatalogItem, tags: string[]): boolean => {
  if (tags.length === 0) return true;
  const text = `${item.name} ${item.description} ${item.category} ${item.location}`.toLocaleLowerCase();
  const terms: Record<string, string[]> = {
    quiet: ["yên tĩnh", "không gian riêng", "quiet"],
    work: ["làm việc", "ổ cắm", "wifi", "work"],
    chill: ["chill", "thư giãn", "view", "relax"],
    checkin: ["sống ảo", "đẹp", "chụp ảnh", "check-in"],
    family: ["gia đình", "trẻ em", "family"],
    date: ["hẹn hò", "lãng mạn", "romantic"],
  };
  return tags.every((tag) => (terms[tag] ?? [tag]).some((term) => text.includes(term)));
};

// Sightseeing and service tabs need the whole city, not only the first page.
async function fetchCityPage(city: string | undefined, search: string) {
  const q = search.trim().toLocaleLowerCase();
  const all = await fetchAllPlaces(city);
  const items = q ? all.filter((item) => item.name.toLocaleLowerCase().includes(q)) : all;
  return { items, meta: { limit: items.length, offset: 0, total: items.length, hasMore: false } };
}

export const useExplore = () => {
  const navigate = useNavigate();
  const { userInfo } = useSelector((state: RootState) => state.user as UserState);

  const [places, setPlaces] = useState<ExploreCatalogItem[]>([]);
  const [savedTrips] = useState<SavedTrip[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // "/explore?category=food" opens a tab directly (e.g. from "Đặt bàn của tôi").
  const [activeCategory, setActiveCategory] = useState<ExploreCategory>(() => {
    const wanted = new URLSearchParams(window.location.search).get("category");
    return wanted === "food" || wanted === "bed" || wanted === "service" || wanted === "all" ? wanted : "pin";
  });
  const [searchTerm, setSearchTerm] = useState("");
  const [viewMode, setViewMode] = useState<"grid" | "map">("grid");
  const [selectedRoutePoints, setSelectedRoutePoints] = useState<ExploreCatalogItem[]>([]);
  const [isOptimizingRoute, setIsOptimizingRoute] = useState(false);
  const [routeGeometry, setRouteGeometry] = useState<[number, number][] | null>(null);
  const [activeMapPointId, setActiveMapPointId] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [filterProvince, setFilterProvince] = useState("2");
  const [filterPriceRange, setFilterPriceRange] = useState("all");
  const [filterSubCategory, setFilterSubCategory] = useState("all");
  const [sortBy, setSortBy] = useState("rating");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [isOptimizeModalOpen, setIsOptimizeModalOpen] = useState(false);
  const [nearbyServices] = useState<ExploreCatalogItem[]>([]);
  const [isFetchingNearby] = useState(false);
  const [primaryActivePointId, setPrimaryActivePointId] = useState<string | null>(null);
  const lastRequestId = useRef(0);
  const visibleCountRef = useRef(ITEMS_PER_PAGE);
  const filteredCountRef = useRef(0);
  const [hasMore, setHasMore] = useState(false);
  const [nextOffset, setNextOffset] = useState(0);
  const [totalCount, setTotalCount] = useState<number | null>(null);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [visibleCount, setVisibleCount] = useState(ITEMS_PER_PAGE);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchTerm), 500);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const fetchPlaces = useCallback(async () => {
    const requestId = ++lastRequestId.current;
    const city = filterProvince === "all" ? undefined : cityForExploreProvince(filterProvince);
    const type = activeCategory === "bed"
      ? "ACCOMMODATION"
      : activeCategory === "food"
        ? "RESTAURANT"
        : activeCategory === "pin"
          ? "PLACE"
          : undefined;
    const cacheKey = `explore-catalog-${activeCategory}-${debouncedSearch}-${city ?? "all"}`;

    setIsLoading(true);
    setError(null);
    setVisibleCount(ITEMS_PER_PAGE);
    setHasMore(false);
    try {
      // The catalog has no SERVICE type: ticket, tour and rental businesses are stored
      // as places, so the services tab reads every place page and keeps those.
      const page = activeCategory === "service"
        || (activeCategory === "pin" && !debouncedSearch)
        ? await fetchCityPage(city, debouncedSearch)
        : await fetchExploreCatalogPage({
            type,
            city,
            q: debouncedSearch,
            sort: sortBy === "for_you" ? "for_you" : undefined,
            limit: 50,
          });
      let catalogItems = page?.items ?? [];
      if (type === "RESTAURANT") {
        // Restaurants that take bookings on VivuGo come first; they may sit beyond the first page.
        const bookable = await fetchExploreCatalogPage({ type, city, q: debouncedSearch, bookableOnly: true, limit: 50 })
          .then((r) => r.items)
          .catch(() => []);
        const ids = new Set(bookable.map((item) => item.id));
        catalogItems = [...bookable, ...catalogItems.filter((item) => !ids.has(item.id))];
      }

      if (requestId !== lastRequestId.current) return;
      setPlaces(catalogItems);
      setHasMore(page?.meta.hasMore ?? false);
      setNextOffset((page?.meta.offset ?? 0) + (page?.meta.limit ?? 0));
      setTotalCount(page?.meta.total ?? null);
      try {
        const { setCache } = await import("../../../utils/DataCache");
        setCache(cacheKey, catalogItems);
      } catch {
        // Cache is only a UI optimization; a cache failure must not block Explore.
      }
    } catch (err) {
      if (requestId === lastRequestId.current) {
        console.error("Explore catalog request failed", err);
        setPlaces([]);
        setError("Không thể tải dữ liệu khám phá. Vui lòng thử lại.");
      }
    } finally {
      if (requestId === lastRequestId.current) setIsLoading(false);
    }
  }, [activeCategory, debouncedSearch, filterProvince, sortBy]);

  useEffect(() => {
    fetchPlaces();
  }, [fetchPlaces]);

  // Client-side filters narrow the loaded rows, so restart the visible window.
  useEffect(() => {
    setVisibleCount(ITEMS_PER_PAGE);
  }, [filterSubCategory, filterPriceRange, selectedTags]);

  const loadMore = useCallback(async () => {
    // Reveal already-fetched rows first; only hit the server when they run out.
    if (visibleCountRef.current < filteredCountRef.current) {
      setVisibleCount((count) => count + ITEMS_PER_PAGE);
      return;
    }
    if (!hasMore || isLoadingMore) return;
    const requestId = lastRequestId.current;
    const city = filterProvince === "all" ? undefined : cityForExploreProvince(filterProvince);
    const type = activeCategory === "bed"
      ? "ACCOMMODATION"
      : activeCategory === "food"
        ? "RESTAURANT"
        : activeCategory === "pin"
          ? "PLACE"
          : undefined;
    setIsLoadingMore(true);
    try {
      const page = await fetchExploreCatalogPage({
        type,
        city,
        q: debouncedSearch,
        limit: 50,
        offset: nextOffset,
        sort: sortBy === "for_you" ? "for_you" : undefined,
      });
      if (requestId !== lastRequestId.current) return;
      setPlaces((current) => {
        const seen = new Set(current.map((item) => item.id));
        return [...current, ...page.items.filter((item) => !seen.has(item.id))];
      });
      setHasMore(page.meta.hasMore);
      setNextOffset(page.meta.offset + page.meta.limit);
      setTotalCount(page.meta.total);
      setVisibleCount((count) => count + ITEMS_PER_PAGE);
    } catch {
      toast.error("Không tải thêm được địa điểm. Vui lòng thử lại.");
    } finally {
      setIsLoadingMore(false);
    }
  }, [activeCategory, debouncedSearch, filterProvince, hasMore, isLoadingMore, nextOffset, sortBy]);

  useEffect(() => {
    if (!activeMapPointId) {
      setPrimaryActivePointId(null);
      return;
    }
    const activeItem = places.find((item) => item.id === activeMapPointId);
    setPrimaryActivePointId(activeItem?.id ?? null);
  }, [activeMapPointId, places]);

  const handleCloseDetail = useCallback(() => {
    setActiveMapPointId(null);
    setPrimaryActivePointId(null);
  }, []);

  const filteredData = useMemo(() => {
    const searchLower = debouncedSearch.toLocaleLowerCase();
    const result = places.filter((item) => {
      // Ticket and tour sellers live in the services tab only (a search still finds them).
      const service = item.type === "pin" && isService(item.name);
      const matchesMainCategory = activeCategory === "service"
        ? service
        : (activeCategory === "all" || item.type === activeCategory) && (!service || searchLower !== "");
      const category = item.category.toLocaleLowerCase();
      const selectedCategory = filterSubCategory.toLocaleLowerCase();
      const matchesSubCategory = filterSubCategory === "all" || category.includes(selectedCategory);
      // City is already filtered server-side (catalog cities carry suffixes like "Đà Nẵng 51000",
      // so a strict client-side equality check silently dropped most rows).

      let matchesPrice = true;
      if (filterPriceRange !== "all") {
        matchesPrice = item.averagePrice !== null;
        if (matchesPrice && filterPriceRange === "budget") matchesPrice = item.averagePrice < 500000;
        if (matchesPrice && filterPriceRange === "mid") matchesPrice = item.averagePrice >= 500000 && item.averagePrice <= 2000000;
        if (matchesPrice && filterPriceRange === "luxury") matchesPrice = item.averagePrice > 2000000;
      }

      const matchesSearch = !searchLower ||
        `${item.name} ${item.description} ${item.location}`.toLocaleLowerCase().includes(searchLower);
      return matchesMainCategory && matchesSubCategory && matchesPrice &&
        matchesSearch && semanticMatches(item, selectedTags);
    });

    const sorted = result.sort((a, b) => {
      if (sortBy !== "rating") return 0;
      if (activeCategory === "food" && a.canBook !== b.canBook) return a.canBook ? -1 : 1;
      return popularity(b.rating, b.reviewCount) - popularity(a.rating, a.reviewCount);
    });
    if (searchLower || activeCategory === "service") return sorted;
    // Google lists one attraction several times; show each name once.
    const seen = new Set<string>();
    return sorted.filter((item) => {
      if (item.type !== "pin") return true;
      const key = item.name.normalize("NFC").toLocaleLowerCase("vi").trim();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [places, activeCategory, filterPriceRange, filterSubCategory, sortBy, selectedTags, debouncedSearch]);

  const totalPages = Math.ceil(filteredData.length / ITEMS_PER_PAGE);
  useEffect(() => {
    visibleCountRef.current = visibleCount;
    filteredCountRef.current = filteredData.length;
  }, [visibleCount, filteredData.length]);
  // The hero carousel shows a growing window; "Xem thêm" extends it (then fetches the next server page).
  const displayedData = useMemo(
    () => filteredData.slice(0, visibleCount),
    [filteredData, visibleCount],
  );
  const canLoadMore = visibleCount < filteredData.length || hasMore;

  const handleSearchChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setSearchTerm(event.target.value);
    setCurrentPage(1);
  };

  const handleCategoryChange = (category: string) => {
    setActiveCategory(category as ExploreCategory);
    setFilterSubCategory("all");
    setCurrentPage(1);
  };

  const handleTagToggle = (tagId: string) => {
    setSelectedTags((current) => current.includes(tagId)
      ? current.filter((tag) => tag !== tagId)
      : [...current, tagId]);
    setCurrentPage(1);
  };

  const handleToggleRouteSelection = (item: ExploreCatalogItem) => {
    const exists = selectedRoutePoints.some((point) => point.id === item.id);
    if (exists) {
      setSelectedRoutePoints((current) => current.filter((point) => point.id !== item.id));
      setRouteGeometry(null);
      return;
    }

    if (selectedRoutePoints.length > 0 && item.city !== selectedRoutePoints[0].city) {
      toast.error("Vui lòng chỉ chọn các địa điểm trong cùng một khu vực!");
      return;
    }
    if (selectedRoutePoints.length >= 10) {
      toast.warning("Tối đa 10 địa điểm!");
      return;
    }
    setSelectedRoutePoints((current) => [...current, item]);
    setRouteGeometry(null);
    toast.success(`Đã thêm ${item.name}`);
  };

  const handleOptimizeRoute = () => {
    if (selectedRoutePoints.length >= 2) setIsOptimizeModalOpen(true);
  };

  const confirmOptimize = async (config: any) => {
    if (!userInfo) {
      toast.error("Vui lòng đăng nhập để sử dụng tính năng này!");
      setIsOptimizeModalOpen(false);
      return;
    }

    setIsOptimizeModalOpen(false);
    setIsOptimizingRoute(true);
    toast.info("AI đang tối ưu hóa lộ trình...");
    try {
      const budgetMap: Record<string, number> = {
        "Dưới 5 triệu": 3000000,
        "5 - 10 triệu": 7000000,
        "10 - 20 triệu": 15000000,
        "Trên 20 triệu": 30000000,
      };
      const start = new Date(config.startDate);
      const end = new Date(config.endDate);
      const daysCount = Math.ceil(Math.abs(end.getTime() - start.getTime()) / 86400000) + 1;
      const requestBody: itineraryService.GenerateItineraryRequest = {
        userId: Number(userInfo.id),
        provinceId: Number(filterProvince) || 1,
        days: daysCount,
        budget: budgetMap[config.budget] || 5000000,
        interests: config.interests.map((interest: string) => interest.toLowerCase()),
        startDate: String(config.startDate),
        numberOfPeople: parseInt(config.peopleGroup, 10) || 1,
      };
      const response = await itineraryService.generateItinerary(requestBody);
      if (response.data?.status === 201 || response.data?.status === 200) {
        const itineraryId = response.data?.data?.itineraryId || response.data?.data?.id;
        toast.success("Tối ưu hóa thành công!");
        navigate(`/itinerary-detail/${itineraryId}`);
      } else {
        toast.error(response.data?.message || "Không thể tối ưu hóa lộ trình.");
      }
    } catch (err: any) {
      console.error("Explore itinerary optimization failed", err);
      toast.error(err.response?.data?.message || "Đã xảy ra lỗi khi gọi AI.");
    } finally {
      setIsOptimizingRoute(false);
    }
  };

  const clearRouteSelection = () => {
    setSelectedRoutePoints([]);
    setRouteGeometry(null);
  };

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
    window.scrollTo({ top: 400, behavior: "smooth" });
  };

  return {
    places,
    savedTrips,
    isLoading,
    error,
    activeCategory,
    searchTerm,
    viewMode,
    selectedRoutePoints,
    isOptimizingRoute,
    routeGeometry,
    activeMapPointId,
    currentPage,
    filterProvince,
    filterPriceRange,
    filterSubCategory,
    sortBy,
    debouncedSearch,
    selectedTags,
    isOptimizeModalOpen,
    displayedData,
    filteredData,
    totalPages,
    nearbyServices,
    isFetchingNearby,
    primaryActivePointId,
    setSearchTerm,
    setActiveCategory,
    setViewMode,
    setFilterProvince,
    setFilterSubCategory,
    setFilterPriceRange,
    setSortBy,
    handleSearchChange,
    handleCategoryChange,
    handleTagToggle,
    handleToggleRouteSelection,
    handleOptimizeRoute,
    confirmOptimize,
    clearRouteSelection,
    handlePageChange,
    setActiveMapPointId,
    handleCloseDetail,
    setIsOptimizeModalOpen,
    fetchPlaces,
    loadMore,
    canLoadMore,
    isLoadingMore,
    totalCount,
    cityLabel: CITY_LABELS[filterProvince] ?? "Đà Nẵng",
  };
};
