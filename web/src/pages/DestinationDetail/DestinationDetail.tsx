import React, { useEffect } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import "aos/dist/aos.css";

// Import các Component con
import styles from "./DestinationDetail.module.scss";
import DestHero from "./components/DestHero/DestHero";
import QuickStats from "./components/QuickStats/QuickStats";
import DestTabs from "./components/DestTabs/DestTabs";
import OverviewTab from "./components/OverviewTab/OverviewTab";
import Sidebar from "./components/Sidebar/Sidebar";
import ReviewsTab from "./components/ReviewsTab/ReviewsTab";
import TipsTab from "./components/TipsTab/TipsTab";
import HighlightLocations from "../Home/components/HighlightLocations/HighlightLocations";
import StatusState from "../../components/Ui/StatusState/StatusState";
import BookingWidget from "../Stays/components/BookingWidget/BookingWidget";
import ReservationWidget from "./components/ReservationWidget/ReservationWidget";
import { useSession } from "../../context/SessionContext";
import { logInteraction } from "../../services/interactionLogger";

import { useDestinationDetail } from "./hooks/useDestinationDetail";

const DestinationDetail: React.FC = () => {
  const [searchParams] = useSearchParams();
  const {
    data,
    isLoading,
    activeTab,
    setActiveTab,
  } = useDestinationDetail();
  const { status, user } = useSession();
  const navigate = useNavigate();
  const { hash, pathname, search } = useLocation();
  const goLogin = (withHash?: string) =>
    navigate("/auth", { state: { from: `${pathname}${search}${withHash ?? hash}` } });
  const canBook = data?.catalog?.type === "ACCOMMODATION" && data.catalog.cta.canBook === true;
  const canReserve = data?.catalog?.type === "RESTAURANT" && data.catalog.cta.canBook === true;

  // One view_detail per opened catalog item.
  const catalogId = data?.catalog ? data.id : undefined;
  const catalogType = data?.catalog?.type;
  const catalogCity = data?.city;
  useEffect(() => {
    if (!catalogId || !catalogType) return;
    logInteraction({
      entityType: catalogType,
      entityId: String(catalogId),
      event: "view_detail",
      surface: "detail",
      context: { city: catalogCity },
    });
  }, [catalogId, catalogType, catalogCity]);

  // "Đặt phòng" on a Stays card links to #booking — bring the booking widget into view.
  useEffect(() => {
    if (hash !== "#booking" || !(canBook || canReserve) || isLoading) return;
    const timer = window.setTimeout(
      () => document.getElementById("booking")?.scrollIntoView({ behavior: "smooth", block: "center" }),
      400,
    );
    return () => window.clearTimeout(timer);
  }, [hash, canBook, canReserve, isLoading]);

  if (isLoading) return (
    <div className={styles.loadingWrapper}>
      <div className={styles.spinner}></div>
      <p>Đang tải dữ liệu địa điểm...</p>
    </div>
  );
  
  if (!data) return (
    <div className={styles.errorWrapper}>
      <StatusState 
        type="error" 
        title="Không tìm thấy địa điểm" 
        description="Có thể địa điểm này đã bị gỡ bỏ hoặc link không chính xác."
        onRetry={() => window.location.reload()}
      />
    </div>
  );

  return (
    <main className={styles.destMain}>
      <DestHero data={data} />
      <QuickStats data={data} />
      <DestTabs activeTab={activeTab} onTabChange={setActiveTab} hideServices />

      <div className={styles.destContentGrid}>
        <div className={styles.destLeft}>
          {activeTab === "overview" && <OverviewTab data={data} />}
          {activeTab === "reviews" && (
            <ReviewsTab reviews={data.reviewsData} rating={data.rating} reviewsText={data.reviews} catalog={data.catalog} />
          )}
          {activeTab === "tips" && <TipsTab tips={data.travelTips} />}
        </div>
        
        <div className={styles.sidebarStack}>
          <Sidebar data={data} />
          {data.catalog && !canBook && !canReserve && (
            <div className={styles.catalogNotice} role="status">
              {data.catalog.provenance.attributionRequired && (
                <strong>Nguồn khám phá bên ngoài · </strong>
              )}
              {data.catalog.cta.reason === "STALE"
                ? "Thông tin cần được làm mới trước khi sử dụng."
                : data.catalog.cta.reason === "INVENTORY_UNAVAILABLE"
                  ? "Hiện chưa có phòng khả dụng để đặt trên VivuGo."
                  : "Đây là thông tin khám phá, chưa hỗ trợ đặt trực tiếp trên VivuGo."}
            </div>
          )}
          {canReserve && data.catalog && (
            <div id="booking" style={{ scrollMarginTop: 96 }}>
              <ReservationWidget
                restaurant={data.catalog.slug}
                isAuthenticated={status === "authenticated"}
                defaultName={user?.fullName || undefined}
                onRequireLogin={() => goLogin("#booking")}
              />
            </div>
          )}
          {canBook && data?.id && (
            <div id="booking" style={{ scrollMarginTop: 96 }}>
            <BookingWidget
              accommodationId={String(data.id)}
              isAuthenticated={status === "authenticated"}
              onRequireLogin={() => goLogin("#booking")}
              defaultName={user?.fullName || undefined}
              defaultEmail={user?.email || undefined}
              initial={{
                checkIn: searchParams.get("checkIn") ?? undefined,
                checkOut: searchParams.get("checkOut") ?? undefined,
                guests: Number(searchParams.get("guests")) || undefined,
                rooms: Number(searchParams.get("rooms")) || undefined,
              }}
            />
            </div>
          )}
        </div>
      </div>

      <HighlightLocations
        titlePrimary="Địa điểm"
        titleHighlight="liên quan"
        description={`Những địa điểm tương tự như ${data.name} dành cho bạn.`}
      />
    </main>
  );
};

export default DestinationDetail;