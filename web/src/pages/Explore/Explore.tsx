import React, { useState, useEffect } from "react";
import { cityForExploreProvince, fetchAllPlaces } from "../../services/exploreCatalogService";
import { topSights } from "../../utils/places";
import { useNavigate } from "react-router-dom";
import { 
  CaretLeft, CaretRight, MapTrifold, SquaresFour, Sparkle, Trash, ArrowsMerge, MapPin, CaretUp, CaretDown
} from "@phosphor-icons/react";
import { motion, AnimatePresence } from "framer-motion";
import styles from "./Explore.module.scss";
import VideoHome from "../../assets/video/Da_Nang.mp4";

import CategoryTabs from "./components/CategoryTabs/CategoryTabs";
import FilterBar from "./components/FilterBar/FilterBar";
import TravelCard from "./components/TravelCard/TravelCard";
import ForYouSection from "../../components/ForYou/ForYouSection";
import SkeletonCard from "../../components/Ui/SkeletonCard/SkeletonCard";
import ExploreMap from "./components/ExploreMap/ExploreMap";
import OptimizeConfigModal from "./components/OptimizeConfigModal/OptimizeConfigModal";
import ExploreNewsSection from "./components/ExploreNewsSection/ExploreNewsSection";
import StatusState from "../../components/Ui/StatusState/StatusState";
import { logInteraction } from "../../services/interactionLogger";
import TrendingSection from "../Home/components/TrendingSection/TrendingSection";

import { useExplore } from "./hooks/useExplore";

const Explore: React.FC = () => {
  const navigate = useNavigate();
  const {
    isLoading, error, activeCategory, searchTerm, viewMode, 
    selectedRoutePoints, isOptimizingRoute, routeGeometry, activeMapPointId, 
    currentPage, filterProvince, filterPriceRange, filterSubCategory, 
    selectedTags, isOptimizeModalOpen,
    displayedData, filteredData, totalPages, nearbyServices, primaryActivePointId,
    handleSearchChange, handleCategoryChange,
    handleTagToggle, handleToggleRouteSelection, handleOptimizeRoute, confirmOptimize,
    clearRouteSelection, handlePageChange, setActiveMapPointId,
    setIsOptimizeModalOpen, setFilterProvince, setFilterSubCategory, setFilterPriceRange,
    fetchPlaces, setViewMode, handleCloseDetail,
    loadMore, canLoadMore, isLoadingMore, totalCount, sortBy, setSortBy
  } = useExplore();

  const [activeIndex, setActiveIndex] = useState(0);
  const [mousePosition, setMousePosition] = useState({ x: 0, y: 0 });

  const handleMouseMove = (e: React.MouseEvent) => {
    const { clientX, clientY } = e;
    const { innerWidth, innerHeight } = window;
    const x = (clientX / innerWidth - 0.5) * 20;
    const y = (clientY / innerHeight - 0.5) * 20;
    setMousePosition({ x, y });
  };

  // The slider shows headline sights of the chosen city, whatever tab or search is open below.
  const [sights, setSights] = useState<typeof displayedData>([]);
  useEffect(() => {
    let cancelled = false;
    fetchAllPlaces(filterProvince === "all" ? undefined : cityForExploreProvince(filterProvince))
      .then((items) => {
        if (!cancelled) setSights(topSights(items, 10));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [filterProvince]);

  const handleNext = () => {
    setActiveIndex((prev) => (prev + 1) % sights.length);
  };

  const handlePrev = () => {
    setActiveIndex((prev) => (prev - 1 + sights.length) % sights.length);
  };

  // Reset active index when data changes
  // Only when the leading item changes (new filter/search) -- not when "Xem thêm" appends rows.
  const firstId = sights[0]?.id;
  useEffect(() => {
    setActiveIndex(0);
  }, [firstId]);

  const activePlace = sights[activeIndex] || null;

  // Hero spotlight counts as an impression once it has been on screen for 1 s.
  const spotlightId = activePlace?.id;
  const spotlightType = activePlace?.type;
  const spotlightCity = activePlace?.city;
  useEffect(() => {
    if (!spotlightId || !spotlightType) return;
    const timer = window.setTimeout(() => {
      logInteraction(
        {
          entityType: spotlightType === "food" ? "RESTAURANT" : spotlightType === "bed" ? "ACCOMMODATION" : "PLACE",
          entityId: spotlightId,
          event: "impression",
          surface: "explore",
          context: { city: spotlightCity, position: activeIndex },
        },
        { dedupeKey: `imp|explore|${spotlightId}` },
      );
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [spotlightId, spotlightType, spotlightCity, activeIndex]);

  return (
    <div className={styles.explorePage} onMouseMove={handleMouseMove}>
      {/* PREMIUM NEON PRE-LOADER */}
      <AnimatePresence>
        {isLoading && displayedData.length === 0 && !error && (
          <motion.div 
            className={styles.exploreLoader}
            initial={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.8, ease: "easeInOut" } }}
          >
            <div className={styles.loaderContent}>
              <div className={styles.neonSpinner}>
                <div className={styles.spinnerCircle}></div>
                <div className={styles.spinnerGlow}></div>
              </div>
              <motion.h3 
                animate={{ opacity: [0.4, 1, 0.4] }}
                transition={{ repeat: Infinity, duration: 1.5, ease: "easeInOut" }}
              >
                Đang chuẩn bị chuyến hành trình...
              </motion.h3>
              <p>VivuGo đang đồng bộ dữ liệu tốt nhất cho bạn</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <ForYouSection />
      {/* CINEMATIC VIEW MODE */}
      {viewMode === 'grid' && activePlace && (
        <div className={styles.cinematicHero}>
          {/* MINIMAL VIEW TOGGLE FOR CINEMATIC MODE */}
          <div className={styles.minimalToggle}>
            <div className={styles.viewModeToggle}>
              <button 
                className={`${styles.modeBtn} ${viewMode === 'grid' ? styles.active : ''}`}
                onClick={() => setViewMode('grid')}
              >
                <SquaresFour size={20} weight="fill" />
              </button>
              <button 
                className={`${styles.modeBtn} ${viewMode === 'map' ? styles.active : ''}`}
                onClick={() => setViewMode('map')}
              >
                <MapTrifold size={20} weight="fill" />
              </button>
            </div>
          </div>

          <AnimatePresence mode="wait">
            <motion.div 
              key={activePlace.id}
              className={styles.heroBg}
              initial={{ opacity: 0, scale: 1.1 }}
              animate={{ 
                opacity: 1, 
                scale: 1.05,
                x: -mousePosition.x,
                y: -mousePosition.y
              }}
              exit={{ opacity: 0, scale: 1.2 }}
              transition={{ 
                opacity: { duration: 1 },
                scale: { duration: 1.5 },
                x: { type: "spring", stiffness: 50, damping: 20 },
                y: { type: "spring", stiffness: 50, damping: 20 }
              }}
              style={activePlace.imageUrl ? { backgroundImage: `url(${activePlace.imageUrl})` } : undefined}
            >
              <div className={styles.overlay} />
            </motion.div>
          </AnimatePresence>

          <div className={styles.cinematicContainer}>
            <div className={styles.mainInfo}>
              <AnimatePresence mode="wait">
                <motion.div
                  key={activePlace.id}
                  initial={{ opacity: 0, x: -50 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 20 }}
                  transition={{ duration: 0.6 }}
                >
                  <h1 className={styles.placeTitle}>{activePlace.name}</h1>
                  {sortBy === "for_you" && activePlace.personalization?.matchPercent != null && <p>Phù hợp {activePlace.personalization.matchPercent}%</p>}
                  {sortBy === "for_you" && activePlace.personalization?.reasons?.[0] && <p>{typeof activePlace.personalization.reasons[0] === "string" ? activePlace.personalization.reasons[0] : activePlace.personalization.reasons[0].label}</p>}
                  <div className={styles.placeMeta}>
                    <MapPin size={20} weight="fill" color="#33d7d1" />
                    <span>{activePlace.location}</span>
                  </div>
                  <p className={styles.placeDesc}>{activePlace.description}</p>
                  <div className={styles.placeActions}>
                    <button 
                      className={styles.primaryBtn}
                      onClick={() => navigate(`/catalog/${encodeURIComponent(activePlace.slug)}`)}
                    >
                      XEM CHI TIẾT
                    </button>
                    <button 
                      className={styles.secondaryBtn}
                      onClick={() => handleToggleRouteSelection(activePlace)}
                    >
                      {selectedRoutePoints.some(p => p.id === activePlace.id) ? "BỎ CHỌN" : "THÊM VÀO LỘ TRÌNH"}
                    </button>
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Vertical Thumb Slider */}
            <div className={styles.thumbSection}>
              <button className={styles.navBtn} onClick={handlePrev}>
                <CaretUp size={20} weight="bold" />
              </button>
              
              <div className={styles.thumbList}>
                {Array.from({ length: Math.min(4, sights.length) }).map((_, i) => {
                  const dataIndex = (activeIndex + i) % sights.length;
                  const place = sights[dataIndex];
                  return (
                    <motion.div
                      key={place.id}
                      className={`${styles.thumbItem} ${i === 0 ? styles.active : ""}`}
                      onClick={() => setActiveIndex(dataIndex)}
                      initial={{ opacity: 0, x: 20 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: i * 0.1 }}
                      whileHover={{ 
                        scale: 1.05, 
                        rotateY: i === 0 ? 0 : 10,
                        z: 50
                      }}
                    >
                      <div
                        className={styles.thumbImg}
                        style={place.imageUrl ? { backgroundImage: `url(${place.imageUrl})` } : undefined}
                        role="img"
                        aria-label={place.imageUrl ? place.name : `Chưa có ảnh cho ${place.name}`}
                      />
                      <div className={styles.thumbText}>
                        <h4>{place.name}</h4>
                        <p>{place.location.split(',').pop()}</p>
                      </div>
                      {i === 0 && <div className={styles.activeGlow} />}
                    </motion.div>
                  );
                })}
              </div>

              <button className={styles.navBtn} onClick={handleNext}>
                <CaretDown size={20} weight="bold" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Trending Section (Minimalist TikTok Style) - Moved to TOP of content */}
      {viewMode === 'grid' && <TrendingSection surface="explore" />}

      <main className={styles.mainContainer}>
        {viewMode === 'grid' && (
          <div className={styles.gridToolbar}>
            <CategoryTabs
              activeCategory={activeCategory}
              onCategoryChange={handleCategoryChange}
            />
            <FilterBar
              searchTerm={searchTerm} activeTab={activeCategory} onSearchChange={handleSearchChange}
              provinceValue={filterProvince} categoryValue={filterSubCategory} priceValue={filterPriceRange}
              onProvinceChange={setFilterProvince} onCategoryChange={setFilterSubCategory} onPriceRangeChange={setFilterPriceRange}
              selectedTags={selectedTags} onTagToggle={handleTagToggle}
            />
            <label className={styles.sortBar}><span>Sắp xếp</span><select className={styles.sortSelect} value={sortBy} onChange={e => setSortBy(e.target.value)}><option value="rating">Đánh giá cao</option><option value="for_you">Phù hợp với bạn</option></select></label>
          </div>
        )}
        {viewMode === 'grid' && error && (
          <StatusState
            type="error"
            title="Không tải được dữ liệu khám phá"
            description={error}
            retryLabel="Thử lại"
            onRetry={() => void fetchPlaces()}
          />
        )}
        {viewMode === 'grid' && !error && !isLoading && displayedData.length === 0 && (
          <StatusState
            type="empty"
            title="Chưa có địa điểm phù hợp"
            description="Thử đổi từ khóa, khu vực hoặc bộ lọc để xem thêm kết quả."
          />
        )}
        {viewMode === 'grid' && !error && displayedData.length > 0 && (
          <>
            <div className={styles.placesGrid}>
              {displayedData.map((place, idx) => (
                <TravelCard
                  key={place.id}
                  impression={{
                    entityType: place.type === "food" ? "RESTAURANT" : place.type === "bed" ? "ACCOMMODATION" : "PLACE",
                    entityId: place.id,
                    surface: "explore",
                    city: place.city,
                    position: idx,
                  }}
                  image={place.imageUrl}
                  title={place.name}
                  rating={place.rating}
                  location={place.location}
                  description={place.description}
                  isHot={place.isHot}
                  price={place.averagePrice}
                  onDetail={() => navigate(`/catalog/${encodeURIComponent(place.slug)}`)}
                  onAddToItinerary={() => handleToggleRouteSelection(place)}
                  isInItinerary={selectedRoutePoints.some((p) => p.id === place.id)}
                >
                  {place.type === "food" && place.canBook && <span className={styles.bookableTag}>Đặt bàn qua VivuGo</span>}
                </TravelCard>
              ))}
            </div>
            <div className={styles.loadMoreBar}>
              <span>
                Đang hiển thị {displayedData.length}
                {totalCount !== null ? ` / ${totalCount}` : ""} địa điểm
              </span>
              {canLoadMore && (
                <button type="button" onClick={() => void loadMore()} disabled={isLoadingMore}>
                  {isLoadingMore ? "Đang tải…" : "Xem thêm"}
                </button>
              )}
            </div>
          </>
        )}
        {viewMode === 'map' && (
          <div className={styles.mapViewWrapper}>
            {/* STATIC FILTERS FOR MAP MODE */}
            <div className={styles.mapFiltersStatic}>
              <div className={styles.filterInner}>
                <div style={{ flex: 1 }} />
                <div className={styles.viewModeToggle}>
                  <button 
                    className={`${styles.modeBtn} ${viewMode === 'grid' ? styles.active : ''}`}
                    onClick={() => setViewMode('grid')}
                  >
                    <SquaresFour size={20} weight="fill" />
                  </button>
                  <button 
                    className={`${styles.modeBtn} ${viewMode === 'map' ? styles.active : ''}`}
                    onClick={() => setViewMode('map')}
                  >
                    <MapTrifold size={20} weight="fill" />
                  </button>
                </div>
              </div>
              <div className={styles.searchContainer}>
                <FilterBar
                  searchTerm={searchTerm} activeTab={activeCategory} onSearchChange={handleSearchChange}
                  provinceValue={filterProvince} categoryValue={filterSubCategory} priceValue={filterPriceRange}
                  onProvinceChange={setFilterProvince} onCategoryChange={setFilterSubCategory} onPriceRangeChange={setFilterPriceRange}
                  selectedTags={selectedTags} onTagToggle={handleTagToggle}
                />
              </div>
            </div>

            <div className={styles.mapInner}>
              <ExploreMap 
                places={filteredData} selectedPoints={selectedRoutePoints} onToggleSelection={handleToggleRouteSelection}
                activePointId={activeMapPointId} onPointClick={setActiveMapPointId} routeGeometry={routeGeometry}
                activeCategory={activeCategory} nearbyServices={nearbyServices}
                primaryActivePointId={primaryActivePointId} onClosePanel={handleCloseDetail}
                onCategoryChange={handleCategoryChange}
              />
            </div>
          </div>
        )}

        {/* Floating Route Selection Panel */}
        {selectedRoutePoints.length > 0 && (
          <div className={styles.floatingRoutePanel}>
             <div className={styles.routeHeader}>
                <div className={styles.routeTitle}>
                   <Sparkle size={20} weight="fill" color="#33d7d1" />
                   <span>Lộ trình ({selectedRoutePoints.length})</span>
                </div>
                <button className={styles.clearBtn} onClick={clearRouteSelection}><Trash size={18} /></button>
             </div>
             <div className={styles.routeList}>
                {selectedRoutePoints.map(p => (
                   <div key={p.id} className={styles.routeItem}>
                      {p.imageUrl ? <img src={p.imageUrl} alt={p.name} /> : <MapPin size={20} aria-label={`Chưa có ảnh cho ${p.name}`} />}
                   </div>
                ))}
             </div>
             <button className={styles.optimizeBtn} disabled={selectedRoutePoints.length < 2 || isOptimizingRoute} onClick={handleOptimizeRoute}>
                {isOptimizingRoute ? "Đang tính..." : "AI Tối ưu lộ trình"}
             </button>
          </div>
        )}
      </main>

      <OptimizeConfigModal
        isOpen={isOptimizeModalOpen} onClose={() => setIsOptimizeModalOpen(false)} onConfirm={confirmOptimize}
        provinceName={filterProvince === '1' ? "Huế" : filterProvince === '2' ? "Đà Nẵng" : filterProvince === '4' ? "Đà Lạt" : "Quảng Nam"}
      />
      {viewMode === 'grid' && <ExploreNewsSection />}
    </div>
  );
};

export default Explore;
