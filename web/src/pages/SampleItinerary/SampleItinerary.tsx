import React, { useState, useEffect, useRef } from "react";
import AOS from "aos";
import "aos/dist/aos.css";
import { CaretLeft, CaretRight } from "@phosphor-icons/react";
import styles from "./SampleItinerary.module.scss";

// Import Components
import ItineraryHero from "./components/ItineraryHero/ItineraryHero";
import FilterSection from "./components/FilterSection/FilterSection";
import ItineraryCard from "./components/ItineraryCard/ItineraryCard";
import CategoryTabs from "./components/CategoryTabs/CategoryTabs";
import AICustomCTA from "./components/AICustomCTA/AICustomCTA";
import StatusState from "../../components/Ui/StatusState/StatusState";

// Import Types
import type { FilterState } from "./types";
import { getSampleItineraries } from "../../services/itineraryService";
import type { GeneratedItinerary } from "../../services/itineraryService";

// Client-side cache to persist state across component unmount/remount (Stale-While-Revalidate pattern)
let cachedItineraries: GeneratedItinerary[] = [];
let cachedTotalPages = 1;
let cachedTotalElements = 0;
let cachedFilters: FilterState = {
  location: "all",
  priceRange: "all",
  people: 1,
  days: undefined,
};
let cachedActiveCategory = "all";
let cachedCurrentPage = 1;

const SampleItinerary: React.FC = () => {
  const [itineraries, setItineraries] = useState<GeneratedItinerary[]>(cachedItineraries);
  const [isLoading, setIsLoading] = useState(cachedItineraries.length === 0);
  const [isBackgroundLoading, setIsBackgroundLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [filters, setFilters] = useState<FilterState>(cachedFilters);

  const [activeCategory, setActiveCategory] = useState(cachedActiveCategory);
  const [currentPage, setCurrentPage] = useState(cachedCurrentPage);
  const [totalPages, setTotalPages] = useState(cachedTotalPages);
  const [totalElements, setTotalElements] = useState(cachedTotalElements);
  const resultsRef = useRef<HTMLElement>(null);
  const ITEMS_PER_PAGE = 9;

  const fetchItineraries = async () => {
    try {
      const isInitialLoad = itineraries.length === 0;
      if (isInitialLoad) {
        setIsLoading(true);
      } else {
        setIsBackgroundLoading(true);
      }
      setError(null);

      // Map priceRange string to min/maxBudget for the API
      let minBudget: number | undefined;
      let maxBudget: number | undefined;
      
      if (filters.priceRange === "low") {
        maxBudget = 2000000;
      } else if (filters.priceRange === "mid") {
        minBudget = 2000000;
        maxBudget = 5000000;
      } else if (filters.priceRange === "high") {
        minBudget = 5000000;
      }

      const response = await getSampleItineraries({
        page: currentPage - 1, // BE uses 0-based indexing
        size: ITEMS_PER_PAGE,
        provinceId: filters.provinceId,
        minBudget,
        maxBudget,
        days: filters.days,
        interests: activeCategory !== "all" ? [activeCategory] : undefined,
      });

      const resData = response?.data?.data as any;
      if (resData) {
        // Handle both structure types: { content, page } or direct spring data { content, totalPages, ... }
        const content = resData.content || (Array.isArray(resData) ? resData : []);
        const totalP = resData.page?.totalPages || resData.totalPages || 1;
        const totalE = resData.page?.totalElements || resData.totalElements || content.length;
        
        setItineraries(content);
        setTotalPages(totalP);
        setTotalElements(totalE);

        // Update static caches
        cachedItineraries = content;
        cachedTotalPages = totalP;
        cachedTotalElements = totalE;
        cachedFilters = filters;
        cachedActiveCategory = activeCategory;
        cachedCurrentPage = currentPage;
      }
    } catch (err) {
      console.error("Lỗi khi lấy lộ trình mẫu:", err);
      
      setItineraries([]);
      setTotalPages(1);
      setTotalElements(0);
      setError("Không tải được lịch trình mẫu. Vui lòng kiểm tra kết nối và thử lại.");
    } finally {
      setIsLoading(false);
      setIsBackgroundLoading(false);
    }
  };

  useEffect(() => {
    if (itineraries.length > 0) {
      AOS.refresh();
    }
  }, [itineraries]);

  useEffect(() => {
    fetchItineraries();
  }, [filters, activeCategory, currentPage]);

  useEffect(() => {
    AOS.init({
      duration: 1000,
      once: true,
      easing: "ease-out-quad",
    });
  }, []);

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
    window.scrollTo({ top: 400, behavior: "smooth" });
  };

  const handleCategoryChange = (cat: string) => {
    setActiveCategory(cat);
    setCurrentPage(1);
  };

  const getPageNumbers = () => {
    const delta = 1;
    const range = [];
    for (
      let i = Math.max(2, currentPage - delta);
      i <= Math.min(totalPages - 1, currentPage + delta);
      i++
    ) {
      range.push(i);
    }

    if (currentPage > 1 + delta + 1) {
      range.unshift("...");
    }
    if (currentPage < totalPages - delta - 1) {
      range.push("...");
    }

    range.unshift(1);
    if (totalPages > 1) range.push(totalPages);

    return range;
  };

  return (
    <div className={styles.pageWrapper}>
      <ItineraryHero />
      <FilterSection
        filters={filters}
        onFilterChange={setFilters}
        onSubmit={() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
      />
      <main ref={resultsRef} className={styles.mainContent}>
        <div className={styles.container}>
          <div data-aos="fade-up" data-aos-delay="200">
            <CategoryTabs 
              activeCategory={activeCategory} 
              onCategoryChange={handleCategoryChange} 
            />
          </div>

          <div className={`${styles.itineraryGrid} ${isBackgroundLoading ? styles.gridLoading : ""}`}>
            {isLoading ? (
              <div className={styles.loadingState}>
                <div className={styles.spinner}></div>
                <p>Đang tải dữ liệu lộ trình...</p>
              </div>
            ) : error ? (
              <div className={styles.statusWrapper}>
                <StatusState 
                  type="error" 
                  description={error}
                  onRetry={() => void fetchItineraries()}
                />
              </div>
            ) : itineraries.length > 0 ? (
              itineraries.map((itinerary, index) => (
                <div key={itinerary.itineraryId || `iti-${index}`} data-aos="fade-up" data-aos-delay={index * 100}>
                  <ItineraryCard data={itinerary} />
                </div>
              ))
            ) : (
              <div className={styles.statusWrapper}>
                <StatusState 
                  type="empty" 
                  title="Không tìm thấy lộ trình"
                  description="Thử thay đổi bộ lọc hoặc tỉnh thành để khám phá thêm nhiều lộ trình nhé!"
                />
              </div>
            )}
          </div>

          {totalPages > 1 && (
            <div className={styles.paginationContainer} data-aos="fade-up">
              <button
                className={styles.pageNavBtn}
                onClick={() => handlePageChange(Math.max(1, currentPage - 1))}
                disabled={currentPage === 1}
              >
                <CaretLeft size={18} weight="bold" /> Trước
              </button>
              
              <div className={styles.pageNumbers}>
                {getPageNumbers().map((pageNum, idx) => (
                  pageNum === "..." ? (
                    <span key={`dots-${idx}`} className={styles.paginationDots}>...</span>
                  ) : (
                    <button
                      key={`page-${pageNum}`}
                      className={`${styles.pageBtn} ${currentPage === pageNum ? styles.activePage : ""}`}
                      onClick={() => handlePageChange(pageNum as number)}
                    >
                      {pageNum}
                    </button>
                  )
                ))}
              </div>

              <button
                className={styles.pageNavBtn}
                onClick={() => handlePageChange(Math.min(totalPages, currentPage + 1))}
                disabled={currentPage === totalPages}
              >
                Sau <CaretRight size={18} weight="bold" />
              </button>
            </div>
          )}

          <AICustomCTA />
        </div>
      </main>
    </div>
  );
};

export default SampleItinerary;
