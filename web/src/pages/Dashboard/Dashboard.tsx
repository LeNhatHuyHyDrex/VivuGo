import React, { useEffect, useState } from "react";
import AOS from "aos";
import "aos/dist/aos.css";
import styles from "./Dashboard.module.scss";

// Import các Components con
import Sidebar from "./components/Sidebar/Sidebar";
import ClockStation from "./components/ClockStation/ClockStation";
import JourneyMap from "./components/JourneyMap/JourneyMap";
import AIInsightCard from "./components/AIInsightCard/AIInsightCard";
import BudgetAnalysis from "./components/BudgetAnalysis/BudgetAnalysis";
import TripCard from "./components/TripCard/TripCard";
import AddTripCard from "./components/AddTripCard/AddTripCard";
import FavoritePlaces from "./components/FavoritePlaces/FavoritePlaces";
import UserReviews from "../Profile/components/UserReviews/UserReviews";
import WeatherDashboard from "./components/WeatherDashboard/WeatherDashboard";

// Import Types
import type { TripPlan } from "./types";
import { archiveTrip, getUserTrips } from "../../services/itineraryService";
import { getUserReviews } from "../../services/reviewService";
import { getFavorites } from "../../services/profileService";
import { listMyBookings } from "../../services/bookingService";
import TodayPanel from "./components/TodayPanel/TodayPanel";
import { nearestTrip, tripPlanFromSaved } from "./tripPlan";
import { apiErrorMessage } from "../../utils/apiError";
import { toast } from "react-toastify";
import { Link, useSearchParams } from "react-router-dom";
import { List } from "@phosphor-icons/react";

type DashboardTab = "itineraries" | "favorites" | "reviews" | "weather";
type TripFilter = "all" | "upcoming" | "completed";

const FILTERS: Array<[TripFilter, string]> = [
  ["all", "Tất cả"],
  ["upcoming", "Sắp tới"],
  ["completed", "Đã đi"],
];

const Dashboard: React.FC = () => {
  const [searchParams] = useSearchParams();
  const [trips, setTrips] = useState<TripPlan[]>([]);
  const [favoritesCount, setFavoritesCount] = useState(0);
  const [reviewsCount, setReviewsCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<DashboardTab>("itineraries");
  const [filter, setFilter] = useState<TripFilter>("all");
  const [selectedTripId, setSelectedTripId] = useState<string | null>(null);

  // Sync tab with URL query param
  useEffect(() => {
    const tabParam = searchParams.get("tab");
    if (tabParam === "favorites" || tabParam === "reviews" || tabParam === "itineraries" || tabParam === "weather") {
      setActiveTab(tabParam);
    } else if (!tabParam) {
      setActiveTab("itineraries");
    }
  }, [searchParams]);

  useEffect(() => {
    AOS.init({ duration: 800, once: true });
    void fetchDashboardData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleSidebar = () => setIsSidebarCollapsed(!isSidebarCollapsed);

  const fetchDashboardData = async () => {
    setIsLoading(true);
    setLoadError("");
    // Independent requests: a failing reviews call must never hide the trip list.
    const [tripsResult, reviewsResult, bookingsResult, favoritesResult] = await Promise.allSettled([
      getUserTrips(),
      getUserReviews(),
      listMyBookings(),
      getFavorites(),
    ]);
    if (favoritesResult.status === "fulfilled") {
      setFavoritesCount(favoritesResult.value.data?.data?.length ?? 0);
    }
    const bookings = bookingsResult.status === "fulfilled" ? bookingsResult.value : [];

    if (tripsResult.status === "fulfilled") {
      setTrips(tripsResult.value.map((trip) => tripPlanFromSaved(trip, bookings)));
    } else {
      console.error("Không tải được lịch trình:", tripsResult.reason);
      setLoadError(apiErrorMessage(tripsResult.reason, "Không tải được danh sách lịch trình."));
    }

    if (reviewsResult.status === "fulfilled") {
      const rawData = reviewsResult.value.data?.data as any;
      if (Array.isArray(rawData)) setReviewsCount(rawData.length);
      else if (rawData && typeof rawData === "object") {
        const total = rawData.totalElements ?? rawData.page?.totalElements;
        if (total !== undefined) setReviewsCount(total);
        else if (Array.isArray(rawData.content)) setReviewsCount(rawData.content.length);
      }
    }
    setIsLoading(false);
  };

  const handleDeleteTrip = async (trip: TripPlan) => {
    if (!window.confirm(`Xóa lịch trình "${trip.title}"?`)) return;
    try {
      await archiveTrip(trip.id);
      setTrips((current) => current.filter((t) => t.id !== trip.id));
      setSelectedTripId((current) => (current === trip.id ? null : current));
      toast.success("Đã xóa lịch trình.");
    } catch (e) {
      toast.error(apiErrorMessage(e, "Không xóa được lịch trình."));
    }
  };

  const getHeaderContent = () => {
    switch (activeTab) {
      case "weather":
        return {
          title: "Dự báo thời tiết",
          subtitle: "Theo dõi điều kiện thời tiết tại các điểm đến của bạn",
          count: null,
          suffix: "",
        };
      case "favorites":
        return {
          title: "Địa điểm yêu thích",
          subtitle: `Bạn đã lưu `,
          count: favoritesCount,
          suffix: " địa điểm vào danh sách",
        };
      case "reviews":
        return {
          title: "Lịch sử đánh giá",
          subtitle: `Bạn đã chia sẻ `,
          count: reviewsCount,
          suffix: " đánh giá với cộng đồng",
        };
      default:
        return {
          title: "Quản lý lịch trình",
          subtitle: `Bạn có `,
          count: trips.length,
          suffix: " chuyến đi đang được quản lý",
        };
    }
  };

  const header = getHeaderContent();
  // "Hành trình sắp tới" + AI insight follow the nearest trip; the budget follows the clicked trip.
  const upcomingTrip = nearestTrip(trips);
  const budgetTrip = trips.find((t) => t.id === selectedTripId) ?? upcomingTrip;
  const visibleTrips = trips.filter((t) =>
    filter === "all" ? true : filter === "completed" ? t.status === "completed" : t.status !== "completed",
  );

  return (
    <div className={`${styles.dashboardLayout} ${isSidebarCollapsed ? styles.collapsed : ""}`}>
      <Sidebar
        isCollapsed={isSidebarCollapsed}
        onToggle={toggleSidebar}
        isMobileOpen={isMobileSidebarOpen}
        onMobileClose={() => setIsMobileSidebarOpen(false)}
      />

      <main className={styles.mainContent}>
        <div className={styles.mobileTopBar}>
          <button
            type="button"
            className={styles.mobileMenuBtn}
            onClick={() => setIsMobileSidebarOpen(true)}
            aria-label="Mở menu điều hướng"
          >
            <List size={22} weight="bold" />
            <span>Menu</span>
          </button>
          <span className={styles.mobileBrand}>DASHBOARD</span>
        </div>
        <div className={`${styles.pageContent} ${activeTab === "weather" ? styles.weatherPage : ""}`}>
          {activeTab === "itineraries" && (
            <>
              <TodayPanel trip={upcomingTrip} />

              {/* Row 1: Clock & Map */}
              <div className={styles.topRow}>
                <div className={styles.clockCol}>
                  <ClockStation />
                </div>
                <div className={styles.mapCol}>
                  <JourneyMap trip={upcomingTrip} />
                </div>
              </div>

              <div className={styles.midRow}>
                <AIInsightCard trip={upcomingTrip} />
                <BudgetAnalysis trip={budgetTrip} isSelected={!!selectedTripId && budgetTrip?.id === selectedTripId} />
              </div>
            </>
          )}

          {/* Unified Management Header */}
          {activeTab !== "weather" && (
            <div className={styles.sectionHeader}>
              <div className={styles.headerTitle}>
                <h2>{header.title}</h2>
                <p>
                  {header.subtitle} {header.count !== null && <span>{header.count}</span>} {header.suffix}
                </p>
                {activeTab === "itineraries" && favoritesCount > 0 && (
                  <p>
                    Đã lưu <span>{favoritesCount}</span> địa điểm ·{" "}
                    <Link to="/profile" style={{ color: "#0d9488", fontWeight: 600 }}>Xem yêu thích</Link>
                  </p>
                )}
              </div>

              {activeTab === "itineraries" && (
                <div className={styles.tripFilters}>
                  {FILTERS.map(([key, label]) => (
                    <button
                      key={key}
                      className={`${styles.filterBtn} ${filter === key ? styles.active : ""}`}
                      onClick={() => setFilter(key)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Tab Content Rendering */}
          <div className={styles.tabContentArea}>
            {activeTab === "itineraries" && (
              <div className={styles.tripGrid}>
                {isLoading ? (
                  <div className={styles.loading}>Đang tải lộ trình của bạn...</div>
                ) : (
                  <>
                    {loadError && <div className={styles.loading}>{loadError}</div>}
                    {visibleTrips.map((trip) => (
                      <TripCard
                        key={trip.id}
                        data={trip}
                        isSelected={budgetTrip?.id === trip.id}
                        onSelect={() => setSelectedTripId(trip.id)}
                        onDelete={() => handleDeleteTrip(trip)}
                      />
                    ))}
                    <AddTripCard />
                  </>
                )}
              </div>
            )}

            {activeTab === "favorites" && <FavoritePlaces />}

            {activeTab === "reviews" && (
              <div className={styles.reviewsWrapper}>
                <UserReviews />
              </div>
            )}

            {activeTab === "weather" && <WeatherDashboard />}
          </div>
        </div>
      </main>
    </div>
  );
};

export default Dashboard;
