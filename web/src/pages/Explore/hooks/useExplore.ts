import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import type { RootState } from "../../../redux/store";
import type { UserState } from "../../../redux/slices/userSlice";
import { 
  getHighlightLocations, 
  getHighlightRestaurants, 
  getHighlightAttractionsByKeyword,
  getHighlightRestaurantsByKeyword,
  type HighlightItem 
} from "../../../services/highlightService";
import { getHotels, getHotelsByKeyword } from "../../../services/hotelService";
import type { SavedTrip } from "../../../services/profileService";
import { getCache, setCache } from "../../../utils/DataCache";
import * as adminService from "../../../services/adminService";
import * as itineraryService from "../../../services/itineraryService";

const ITEMS_PER_PAGE = 9;




export const useExplore = () => {
  const navigate = useNavigate();
  const { userInfo } = useSelector((state: RootState) => state.user as UserState);
  
  const [places, setPlaces] = useState<HighlightItem[]>([]);
  const [savedTrips, setSavedTrips] = useState<SavedTrip[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState("pin");
  const [searchTerm, setSearchTerm] = useState("");
  const [viewMode, setViewMode] = useState<"grid" | "map">("grid");
  const [selectedRoutePoints, setSelectedRoutePoints] = useState<HighlightItem[]>([]);
  const [isOptimizingRoute, setIsOptimizingRoute] = useState(false);
  const [routeGeometry, setRouteGeometry] = useState<[number, number][] | null>(null);
  const [activeMapPointId, setActiveMapPointId] = useState<string | number | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [filterProvince, setFilterProvince] = useState("2");
  const [filterPriceRange, setFilterPriceRange] = useState("all");
  const [filterSubCategory, setFilterSubCategory] = useState("all");
  const [sortBy, setSortBy] = useState("rating");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [isOptimizeModalOpen, setIsOptimizeModalOpen] = useState(false);
  const [nearbyServices, setNearbyServices] = useState<HighlightItem[]>([]);
  const [isFetchingNearby] = useState(false);
  const [primaryActivePointId, setPrimaryActivePointId] = useState<string | number | null>(null);

  const lastRequestId = useRef(0);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchTerm), 500);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  // The current backend has no favorites route, so this remains empty until
  // the documented `/v1/me/favorites` contract is implemented server-side.

  const fetchPlaces = useCallback(async () => {
    const requestId = ++lastRequestId.current;
    const cacheKey = `explore-${activeCategory}-${debouncedSearch}-${filterProvince}`;
    const cachedData = getCache(cacheKey);

    if (cachedData) {
      setPlaces(cachedData);
      setIsLoading(false);
      setError(null);
      return;
    }

    setIsLoading(true);
    setPlaces([]);
    setError(null);

    try {
      const isSearching = debouncedSearch.trim().length > 0;
      const limit = 500; 
      
      let hotelsRes, restaurantsRes, attractionsRes, servicesRes;
      
      if (activeCategory === "all") {
        const allLimit = 500;
        [hotelsRes, restaurantsRes, attractionsRes, servicesRes] = await Promise.all([
          isSearching ? getHotelsByKeyword(debouncedSearch, 0, allLimit) : getHotels(0, allLimit, filterProvince),
          isSearching ? getHighlightRestaurantsByKeyword(debouncedSearch, 0, allLimit) : getHighlightRestaurants(allLimit, filterProvince),
          isSearching ? getHighlightAttractionsByKeyword(debouncedSearch, 0, allLimit) : getHighlightLocations(allLimit, filterProvince),
          adminService.fetchAllNearbyServices(0, 50)
        ]);
      } else if (activeCategory === "bed") {
        hotelsRes = isSearching ? await getHotelsByKeyword(debouncedSearch, 0, limit) : await getHotels(0, limit, filterProvince);
      } else if (activeCategory === "food") {
        restaurantsRes = isSearching ? await getHighlightRestaurantsByKeyword(debouncedSearch, 0, limit) : await getHighlightRestaurants(limit, filterProvince);
      } else if (activeCategory === "pin") {
        attractionsRes = isSearching ? await getHighlightAttractionsByKeyword(debouncedSearch, 0, limit) : await getHighlightLocations(limit, filterProvince);
      } else if (activeCategory === "service") {
        servicesRes = await adminService.fetchAllNearbyServices(0, 100);
      }

      if (requestId !== lastRequestId.current) return;

      const extractContent = (res: any) => {
        const rawData = res?.data?.data;
        if (!rawData) return [];
        return Array.isArray(rawData) ? rawData : (rawData.content || []);
      };

      const extractCoords = (raw: string) => {
        if (!raw) return null;
        const match = raw.match(/(-?\d+\.?\d*)\s*,\s*(-?\d+\.?\d*)/);
        if (match) return { lat: parseFloat(match[1]), lng: parseFloat(match[2]) };
        return null;
      };

      const mapWithCoords = (items: any[]) => {
        return items.map(item => {
          const coords = extractCoords(item.location) || 
                         ((item.latitude && item.longitude) ? { lat: item.latitude, lng: item.longitude } : null);
          
          return {
            ...item,
            latitude: coords?.lat || item.latitude,
            longitude: coords?.lng || item.longitude,
            uniqueId: item.uniqueId || `${item.type || 'unknown'}-${item.id}`
          };
        });
      };

      const mappedServices = extractContent(servicesRes).map((s: any) => {
        let type = s.serviceType.toLowerCase();
        if (type === 'restaurant') type = 'food';
        if (type === 'hotel') type = 'bed';
        
        const coords = extractCoords(s.location) || ((s.latitude && s.longitude) 
          ? { lat: s.latitude, lng: s.longitude }
          : null);

        return {
          ...s,
          name: s.serviceName,
          type: type,
          location: s.address,
          latitude: coords?.lat || s.latitude,
          longitude: coords?.lng || s.longitude,
          rating: s.rating || 5.0,
          averagePrice: 0,
          category: s.serviceType,
          uniqueId: `service-${s.id}`,
          isService: true
        };
      });

      const allItems = [
        ...mapWithCoords(extractContent(hotelsRes)),
        ...mapWithCoords(extractContent(restaurantsRes)),
        ...mapWithCoords(extractContent(attractionsRes)),
        ...mappedServices
      ];

      const uniqueItems = allItems
        .filter(item => {
          if (!item || (!item.id && !item.uniqueId)) return false;
          const name = (item.name || "").trim();
          const invalidNames = ["unknown attraction", "Ä‘á»‹a Ä‘iá»ƒm tham quan", "be Ä‘ang thiáº¿u", "Ä‘ang cáº­p nháº­t", "null", "undefined"];
          const isBasicValid = name && !invalidNames.some(invalid => name.toLowerCase().includes(invalid));
          return isBasicValid && item.status === 'ACTIVE';
        });

      setCache(cacheKey, uniqueItems);

      if (activeCategory === "all" && !debouncedSearch) {
        const hotels = uniqueItems.filter(i => i.type === "bed");
        const foods = uniqueItems.filter(i => i.type === "food");
        const pins = uniqueItems.filter(i => i.type === "pin");
        if (hotels.length > 0) setCache("explore-bed-", hotels);
        if (foods.length > 0) setCache("explore-food-", foods);
        if (pins.length > 0) setCache("explore-pin-", pins);
      }

      setPlaces(uniqueItems);
    } catch (err) {
      if (requestId === lastRequestId.current) {
        console.error("Lá»—i fetchPlaces:", err);
        setPlaces([]);
        setError("KhÃ´ng thá»ƒ táº£i dá»¯ liá»‡u khÃ¡m phÃ¡. Vui lÃ²ng thá»­ láº¡i.");
      }
    } finally {
      if (requestId === lastRequestId.current) {
        setIsLoading(false);
      }
    }
  }, [debouncedSearch, activeCategory, filterProvince]);

  useEffect(() => {
    fetchPlaces();
  }, [fetchPlaces]);

  // Fetch nearby services when active point changes
  useEffect(() => {
    const fetchNearby = async () => {
      if (!activeMapPointId) {
        if (primaryActivePointId === null) {
          setNearbyServices([]);
        }
        return;
      }

      // Find the item using uniqueId or ID
      const activeItemInPlaces = places.find(p => 
        (p.uniqueId && String(p.uniqueId) === String(activeMapPointId)) || 
        String(p.id) === String(activeMapPointId)
      );
      
      // Case 1: Clicking a Main Location (not a service)
      if (activeItemInPlaces && !activeItemInPlaces.isService) {
        const currentId = activeItemInPlaces.uniqueId || activeItemInPlaces.id;
        setPrimaryActivePointId(currentId);
        console.log(`[Explore] Main point selected: ${activeItemInPlaces.name}`);
        
        // Fetch from API and Scan locally... (logic remains)
        let apiNearby: HighlightItem[] = [];
        const typeMap: Record<string, "hotel" | "restaurant" | "attraction"> = {
          bed: "hotel",
          food: "restaurant",
          pin: "attraction"
        };

        const targetType = typeMap[activeItemInPlaces.type];
        if (targetType) {
          try {
            const res = await adminService.fetchNearbyServicesByTarget(targetType, activeItemInPlaces.id);
            const rawData = res?.data?.data || [];
            
            const extractCoords = (raw: string) => {
              if (!raw) return null;
              const match = raw.match(/(-?\d+\.?\d*)\s*,\s*(-?\d+\.?\d*)/);
              if (match) return { lat: parseFloat(match[1]), lng: parseFloat(match[2]) };
              return null;
            };

            apiNearby = rawData.map((s: any) => {
              let type = s.serviceType.toLowerCase();
              if (type === 'restaurant') type = 'food';
              if (type === 'hotel') type = 'bed';
              const coords = (s.latitude && s.longitude) ? { lat: s.latitude, lng: s.longitude } : extractCoords(s.location);
              return {
                ...s, name: s.serviceName, type, location: s.address,
                latitude: coords?.lat || s.latitude, longitude: coords?.lng || s.longitude,
                rating: s.rating || 5.0, averagePrice: 0, category: s.serviceType,
                uniqueId: `nearby-${s.id}`, isService: true
              };
            });
          } catch (err) {
            console.error("Lá»—i fetchNearbyServices API:", err);
          }
        }

        const calculateDistance = (lat1: number, lon1: number, lat2: number, lon2: number) => {
          const R = 6371; 
          const dLat = (lat2 - lat1) * Math.PI / 180;
          const dLon = (lon2 - lon1) * Math.PI / 180;
          const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
                    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
                    Math.sin(dLon / 2) * Math.sin(dLon / 2);
          const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
          return R * c;
        };

        const localNearby = places.filter(p => {
          if (String(p.id) === String(activeMapPointId)) return false; 
          if (!p.latitude || !p.longitude || !activeItemInPlaces.latitude || !activeItemInPlaces.longitude) return false;
          const dist = calculateDistance(Number(activeItemInPlaces.latitude), Number(activeItemInPlaces.longitude), Number(p.latitude), Number(p.longitude));
          return dist <= 1.2; // Increased scanning radius from 1.2km to 5.0km
        }).map(p => ({ ...p, uniqueId: `local-nearby-${p.id}`, isService: true }));

        const combined = [...apiNearby, ...localNearby];
        
        // Improve unique filtering to avoid key collisions
        const uniqueMap = new Map();
        combined.forEach(item => {
          const key = `${item.type}-${item.id}`;
          if (!uniqueMap.has(key)) {
            uniqueMap.set(key, {
              ...item,
              uniqueId: `service-${key}` // Consistent uniqueId
            });
          }
        });
        
        setNearbyServices(Array.from(uniqueMap.values()));
      } 
      // Case 2: Clicking a Nearby Service
      else {
        // Just keep the current nearbyServices as is, but update the panel info
        console.log(`[Explore] Nearby service selected, keeping current context.`);
      }
    };

    fetchNearby();
  }, [activeMapPointId, places]);

  // Handle clearing when activeMapPointId becomes null explicitly
  const handleCloseDetail = useCallback(() => {
    // If the point being closed is the PRIMARY one, clear everything
    // If not, it means we're closing a service, so we might want to return to primary or stay
    setActiveMapPointId(null);
    setNearbyServices([]);
    setPrimaryActivePointId(null);
  }, []);

  const filteredData = useMemo(() => {
    const searchLower = debouncedSearch.toLowerCase();
    
    const result = (places || [])
      .filter((item) => {
        const matchesMainCategory = 
          activeCategory === "all" || 
          item.type === activeCategory || 
          (activeCategory === "service" && item.isService);
        const itemCategory = item.category?.toUpperCase() || "";
        const matchesSubCategory = filterSubCategory === "all" || itemCategory.includes(filterSubCategory.toUpperCase());
        const itemProvinceId = item.provinceId?.toString() || "0";
        const matchesProvince = filterProvince === "all" || itemProvinceId === filterProvince;
        
        let matchesPrice = true;
        const itemPrice = Number(item.averagePrice) || 0;
        if (filterPriceRange === "budget") matchesPrice = itemPrice >= 0 && itemPrice < 500000;
        else if (filterPriceRange === "mid") matchesPrice = itemPrice >= 500000 && itemPrice <= 2000000;
        else if (filterPriceRange === "luxury") matchesPrice = itemPrice > 2000000;

        let matchesSemantic = true;
        if (selectedTags.length > 0) {
           const itemText = (item.name + item.description + item.category).toLowerCase();
           matchesSemantic = selectedTags.every(tag => {
              if (tag === 'quiet') return itemText.includes('yÃªn tÄ©nh') || itemText.includes('khÃ´ng gian riÃªng');
              if (tag === 'work') return itemText.includes('lÃ m viá»‡c') || itemText.includes('á»• cáº¯m') || itemText.includes('wifi');
              if (tag === 'chill') return itemText.includes('chill') || itemText.includes('thÆ° giÃ£n') || itemText.includes('view');
              if (tag === 'checkin') return itemText.includes('sá»‘ng áº£o') || itemText.includes('Ä‘áº¹p') || itemText.includes('chá»¥p áº£nh');
              if (tag === 'family') return itemText.includes('gia Ä‘Ã¬nh') || itemText.includes('tráº» em');
              if (tag === 'date') return itemText.includes('háº¹n hÃ²') || itemText.includes('lÃ£ng máº¡n');
              return true;
           });
        }

        if (debouncedSearch) {
           const matchesSearch = (item.name + item.description + item.location).toLowerCase().includes(searchLower);
           if (!matchesSearch) return false;
        }

        return matchesMainCategory && matchesSubCategory && matchesProvince && matchesPrice && matchesSemantic;
      });
    
    return result.sort((a, b) => {
        if (sortBy === "rating") return (Number(b.rating) || 0) - (Number(a.rating) || 0);
        if (sortBy === "priceAsc") return (Number(a.averagePrice) || 0) - (Number(b.averagePrice) || 0);
        if (sortBy === "priceDesc") return (Number(b.averagePrice) || 0) - (Number(a.averagePrice) || 0);
        return 0;
      });
  }, [places, activeCategory, filterProvince, filterPriceRange, filterSubCategory, sortBy, selectedTags, debouncedSearch]);

  const totalPages = Math.ceil(filteredData.length / ITEMS_PER_PAGE);
  const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
  const displayedData = useMemo(() => filteredData.slice(startIndex, startIndex + ITEMS_PER_PAGE), [filteredData, startIndex]);

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchTerm(e.target.value);
    setCurrentPage(1);
  };

  const handleCategoryChange = (category: string) => {
    setActiveCategory(category);
    setFilterSubCategory("all");
    setCurrentPage(1);
  };

  const handleTagToggle = (tagId: string) => {
    setSelectedTags(prev => prev.includes(tagId) ? prev.filter(t => t !== tagId) : [...prev, tagId]);
    setCurrentPage(1);
  };

  const handleToggleRouteSelection = (item: HighlightItem) => {
    const exists = selectedRoutePoints.find(p => p.id === item.id);
    if (exists) {
      setSelectedRoutePoints(prev => prev.filter(p => p.id !== item.id));
      setRouteGeometry(null);
    } else {
      if (selectedRoutePoints.length > 0) {
        if (String(item.provinceId) !== String(selectedRoutePoints[0].provinceId)) {
          toast.error("Vui lÃ²ng chá»‰ chá»n cÃ¡c Ä‘á»‹a Ä‘iá»ƒm trong cÃ¹ng má»™t khu vá»±c!");
          return;
        }
      }
      if (selectedRoutePoints.length >= 10) {
        toast.warning("Tá»‘i Ä‘a 10 Ä‘á»‹a Ä‘iá»ƒm!");
        return;
      }
      setSelectedRoutePoints(prev => [...prev, item]);
      setRouteGeometry(null);
      toast.success(`ÄÃ£ thÃªm ${item.name}`);
    }
  };

  const handleOptimizeRoute = () => {
    if (selectedRoutePoints.length < 2) return;
    setIsOptimizeModalOpen(true);
  };

  const confirmOptimize = async (config: any) => {
    if (!userInfo) {
      toast.error("Vui lÃ²ng Ä‘Äƒng nháº­p Ä‘á»ƒ sá»­ dá»¥ng tÃ­nh nÄƒng nÃ y!");
      setIsOptimizeModalOpen(false);
      return;
    }

    setIsOptimizeModalOpen(false);
    setIsOptimizingRoute(true);
    toast.info("AI Ä‘ang tá»‘i Æ°u hÃ³a lá»™ trÃ¬nh...");

    try {
      // Map budget string to number
      const budgetMap: Record<string, number> = {
        "DÆ°á»›i 5 triá»‡u": 3000000,
        "5 - 10 triá»‡u": 7000000,
        "10 - 20 triá»‡u": 15000000,
        "TrÃªn 20 triá»‡u": 30000000
      };

      // Calculate days
      const start = new Date(config.startDate);
      const end = new Date(config.endDate);
      const diffTime = Math.abs(end.getTime() - start.getTime());
      const daysCount = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;

      // Map selected locations
      const selectedLocations = selectedRoutePoints.map(p => ({
        id: p.id,
        type: p.type === 'bed' ? 'HOTEL' : p.type === 'food' ? 'RESTAURANT' : 'ATTRACTION',
        name: p.name
      }));

      const requestBody: itineraryService.GenerateItineraryRequest = {
        userId: Number(userInfo.id),
        provinceId: Number(selectedRoutePoints[0]?.provinceId) || 1,
        days: daysCount,
        budget: budgetMap[config.budget] || 5000000,
        interests: config.interests.map((i: string) => i.toLowerCase()),
        startDate: String(config.startDate),
        numberOfPeople: parseInt(config.peopleGroup) || 1,
        selectedLocations: selectedLocations
      };

      const res = await itineraryService.generateItinerary(requestBody);

      if (res.data?.status === 201 || res.data?.status === 200) {
        const newItineraryId = res.data?.data?.itineraryId || res.data?.data?.id;
        toast.success("Tá»‘i Æ°u hÃ³a thÃ nh cÃ´ng!");
        navigate(`/itinerary-detail/${newItineraryId}`);
      } else {
        toast.error(res.data?.message || "KhÃ´ng thá»ƒ tá»‘i Æ°u hÃ³a lá»™ trÃ¬nh.");
      }
    } catch (err: any) {
      console.error("Lá»—i tá»‘i Æ°u hÃ³a AI:", err);
      toast.error(err.response?.data?.message || "ÄÃ£ xáº£y ra lá»—i khi gá»i AI.");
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

  const handleToggleLike = (_location: HighlightItem) => {
    toast.info("Tính năng yêu thích chưa khả dụng vì backend chưa cung cấp API.");
  };

  return {
    places, savedTrips, isLoading, error, activeCategory, searchTerm, viewMode, 
    selectedRoutePoints, isOptimizingRoute, routeGeometry, activeMapPointId, 
    currentPage, filterProvince, filterPriceRange, filterSubCategory, sortBy, 
    debouncedSearch, selectedTags, isOptimizeModalOpen,
    displayedData, filteredData, totalPages, nearbyServices, isFetchingNearby, primaryActivePointId,
    setSearchTerm, setActiveCategory, setViewMode, setFilterProvince, setFilterSubCategory,
    setFilterPriceRange, setSortBy, handleSearchChange, handleCategoryChange, 
    handleTagToggle, handleToggleRouteSelection, handleOptimizeRoute, confirmOptimize, 
    clearRouteSelection, handlePageChange, handleToggleLike, setActiveMapPointId,
    handleCloseDetail,
    setIsOptimizeModalOpen, fetchPlaces
  };
};
