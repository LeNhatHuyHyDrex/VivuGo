import React from "react";
import { Link } from "react-router-dom";
import "aos/dist/aos.css";
import styles from "./Profile.module.scss";
import ProfileHeader from "./components/ProfileHeader/ProfileHeader";
import ProfileTabs from "./components/ProfileTabs/ProfileTabs";
import ProfileForm from "./components/ProfileForm/ProfileForm";
import ProfileSidebar from "./components/ProfileSidebar/ProfileSidebar";
import UserReviews from "./components/UserReviews/UserReviews";
import MyReservations from "./components/MyReservations/MyReservations";
import MyBookings from "../MyBookings/MyBookings";
import StatusState from "../../components/Ui/StatusState/StatusState";
import { useProfile } from "./hooks/useProfile";

const Profile: React.FC = () => {
  const {
    profile,
    loadError,
    retry,
    activeTab,
    setActiveTab,
    handleAvatarUpdate,
    handleEditClick,
    showPasswordForm,
    setShowPasswordForm,
  } = useProfile();

  if (!profile && loadError)
    return (
      <div className={styles.loadingContainer}>
        <StatusState type="error" title="Không tải được hồ sơ" description={loadError} retryLabel="Thử lại" onRetry={retry} />
      </div>
    );

  if (!profile)
    return (
      <div className={styles.loadingContainer}>
        Đang tải dữ liệu...
      </div>
    );

  return (
    <div className={styles.profilePage}>
      <div className={`${styles.container} ${showPasswordForm ? styles.wide : ""}`}>
        <div data-aos="fade-down">
          <ProfileHeader
            name={profile.fullName}
            email={profile.email}
            badge={profile.badge}
            avatarUrl={profile.avatarUrl}
            coverUrl={profile.coverUrl}
            joinDate={profile.joinDate}
            location={profile.location}
            onAvatarUpdate={handleAvatarUpdate}
            onEditClick={handleEditClick}
          />
        </div>

        <div data-aos="fade-in" data-aos-delay="200">
          <ProfileTabs 
            activeTab={activeTab} 
            setActiveTab={setActiveTab} 
          />
        </div>

        <p style={{ margin: "16px 0 0" }}>
          <Link to="/khao-sat-so-thich" style={{ color: "var(--primary)", fontWeight: 600 }}>
            Khảo sát sở thích — giúp VivuGo gợi ý chính xác hơn
          </Link>
        </p>

        <div className={styles.profileGrid}>
          <div
            className={styles.mainContent}
            data-aos="fade-up"
            data-aos-delay="400"
          >
            {activeTab === "info" && (
              <ProfileForm
                title="Cập nhật thông tin"
                mode="info"
                profile={profile}
              />
            )}
            {activeTab === "password" && (
              <ProfileForm title="Đổi mật khẩu" mode="password" />
            )}
            {activeTab === "reviews" && (
              <UserReviews />
            )}
            {activeTab === "bookings" && <MyBookings embedded />}
            {activeTab === "reservations" && <MyReservations />}
          </div>

          <aside className={styles.sidebarWrapper} data-aos="fade-left" data-aos-delay="500">
            <ProfileSidebar />
          </aside>
        </div>
      </div>
    </div>
  );
};

export default Profile;
