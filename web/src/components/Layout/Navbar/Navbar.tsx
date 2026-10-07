import React, { useState, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  Sparkle,
  CaretDown,
  UserCircle,
  MapTrifoldIcon,
  SignOut,
  List,
  X,
  House,
  Compass,
  BookOpen,
  Newspaper,
  Star,
  FacebookLogo,
  InstagramLogo,
  YoutubeLogo,
  ShieldCheck,
  Storefront,
} from "@phosphor-icons/react";
import { toast } from "react-toastify";
import styles from "./Navbar.module.scss";
import { logo } from "../../../assets/images/img";
import { getCache, setCache } from "../../../utils/DataCache";
import { getHotels } from "../../../services/hotelService";
import { getHighlightLocations, getHighlightRestaurants } from "../../../services/highlightService";
import * as adminService from "../../../services/adminService";
import { useSession } from "../../../context/SessionContext";

// Environment variables for portal URLs
const PARTNER_PORTAL_URL = import.meta.env.VITE_PARTNER_PORTAL_URL || "https://partner.vivugo.vn";
const ADMIN_PORTAL_URL = import.meta.env.VITE_ADMIN_PORTAL_URL || "https://admin.vivugo.vn";

const Navbar: React.FC = () => {
  const { status, user, signOut } = useSession();
  const isLoggedIn = status === "authenticated" && Boolean(user);
  const username = user?.fullName || user?.email || "Người dùng";
  const avatar = user?.avatarUrl || "";
  const userRoles = user?.roles || [];
  const hasRole = (role: string) => userRoles.includes(role);

  const [isScrolled, setIsScrolled] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 20);
    };
    window.addEventListener("scroll", handleScroll);
    handleScroll();
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    setIsMenuOpen(false);
  }, [location]);

  useEffect(() => {
    const timer = setTimeout(() => {
      prefetchExplore();
    }, 6000); 
    return () => clearTimeout(timer);
  }, []);

  const isActive = (path: string) => location.pathname === path;

  const handleLogOut = async (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    try {
      await signOut();
      toast.info("Đã đăng xuất thành công!");
      navigate("/");
    } catch (error) {
      console.error("Lỗi khi đăng xuất Firebase:", error);
      toast.error("Không thể đăng xuất. Vui lòng thử lại.");
    }
  };

  const prefetchExplore = () => {
    const cacheKey = "explore-all--all";
    if (!getCache(cacheKey)) {
      Promise.all([
        getHotels(0, 40, "all"), 
        getHighlightRestaurants(40, "all"),
        getHighlightLocations(40, "all"),
        adminService.fetchAllNearbyServices(0, 50)
      ]).then(([hRes, rRes, lRes, sRes]) => {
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

        const mappedServices = extractContent(sRes).map((s: any) => {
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

        const uniqueItems = [
          ...mapWithCoords(extractContent(hRes)),
          ...mapWithCoords(extractContent(rRes)),
          ...mapWithCoords(extractContent(lRes)),
          ...mappedServices
        ].filter(item => {
          if (!item || (!item.id && !item.uniqueId)) return false;
          const name = (item.name || "").trim();
          const invalidNames = ["unknown attraction", "địa điểm tham quan", "be đang thiếu", "đang cập nhật", "null", "undefined"];
          const isBasicValid = name && !invalidNames.some(invalid => name.toLowerCase().includes(invalid));
          return isBasicValid && item.status === 'ACTIVE';
        });

        setCache(cacheKey, uniqueItems);
        
        // Pre-cache individual categories with aligned keys
        const hotels = uniqueItems.filter(i => i.type === "bed");
        const foods = uniqueItems.filter(i => i.type === "food");
        const pins = uniqueItems.filter(i => i.type === "pin");
        const services = uniqueItems.filter(i => i.isService);
        
        if (hotels.length > 0) setCache("explore-bed--all", hotels);
        if (foods.length > 0) setCache("explore-food--all", foods);
        if (pins.length > 0) setCache("explore-pin--all", pins);
        if (services.length > 0) setCache("explore-service--all", services);

      }).catch(err => console.warn("Prefetch failed:", err));
    }
  };

  return (
    <header className={`${styles.navbar} ${isScrolled ? styles.scrolled : ""}`} data-aos="fade-down" data-aos-duration="800">
      <div className={styles.navContainer}>
        <Link to="/" className={styles.logo}>
          <div className={styles.logoIcon}>
            <img src={logo} alt="Logo" className={styles.logoImg} />
          </div>
        </Link>

        <nav className={styles.navLinks}>
          <Link to="/" className={isActive("/") ? styles.active : ""}>
            Trang chủ
          </Link>
          <Link
            to="/explore"
            className={isActive("/explore") ? styles.active : ""}
            onMouseEnter={prefetchExplore}
          >
            Khám phá
          </Link>
          <Link to="/stays" className={isActive("/stays") ? styles.active : ""}>
            Lưu trú
          </Link>
          <Link to="/sample" className={isActive("/sample") ? styles.active : ""}>
            Lịch trình mẫu
          </Link>
          <Link to="/news" className={isActive("/news") ? styles.active : ""}>
            Tin tức
          </Link>
          <Link to="/review" className={isActive("/review") ? styles.active : ""}>
            Đánh giá
          </Link>
        </nav>

        <div className={styles.navActions}>
        
          
          {isLoggedIn ? (
            <div className={styles.userDropdown}>
              <div className={styles.userTrigger}>
                <span className={styles.userName}>{username}</span>
                <img 
                  src={avatar || `https://ui-avatars.com/api/?name=${username}&background=random&color=fff`} 
                  alt="User Avatar" 
                />
                <CaretDown weight="bold" />
              </div>
              <div className={styles.dropdownMenu}>
                <Link to="/profile" className={styles.dropdownItem}>
                  <UserCircle size={20} /> Trang cá nhân
                </Link>
                <Link to="/dashboard" className={styles.dropdownItem}>
                  <MapTrifoldIcon size={20} /> Lịch trình của tôi
                </Link>
                {hasRole("PARTNER") && (
                  <a href={PARTNER_PORTAL_URL} className={styles.dropdownItem} target="_blank" rel="noopener noreferrer">
                    <Storefront size={20} /> Cổng đối tác
                  </a>
                )}
                {hasRole("ADMIN") && (
                  <a href={ADMIN_PORTAL_URL} className={styles.dropdownItem} target="_blank" rel="noopener noreferrer">
                    <ShieldCheck size={20} /> Quản trị hệ thống
                  </a>
                )}
                <Link to="/sample" className={styles.dropdownItem}>
                  <Sparkle size={20} /> Gợi ý từ AI
                </Link>
                <div className={styles.dropdownDivider}></div>
                <a href="/" onClick={handleLogOut} className={styles.logoutItem}>
                  <SignOut size={20} /> Đăng xuất
                </a>
              </div>
            </div>
          ) : (
            <div className={styles.authGroup}>
              <Link to="/auth" className={styles.loginBtn}>Đăng nhập</Link>
              <Link to="/auth" className={styles.ctaBtn}>Bắt đầu ngay</Link>
            </div>
          )}
        </div>

        {!isMenuOpen && (
          <button className={styles.mobileMenuBtn} onClick={() => setIsMenuOpen(true)} aria-label="Mở menu">
            <List size={28} weight="bold" />
          </button>
        )}

        <div className={`${styles.mobileDrawer} ${isMenuOpen ? styles.open : ""}`}>
          <div className={styles.mobileDrawerContent}>
            <div className={styles.drawerHeader}>
              <button className={styles.drawerCloseBtn} onClick={() => setIsMenuOpen(false)} aria-label="Đóng menu">
                <X size={24} weight="bold" />
              </button>
            </div>
            <nav className={styles.mobileNavLinks}>
              <Link to="/" className={isActive("/") ? styles.active : ""} onClick={() => setIsMenuOpen(false)}>
                <House size={22} weight={isActive("/") ? "fill" : "bold"} />
                <span>Trang chủ</span>
              </Link>
              <Link to="/explore" className={isActive("/explore") ? styles.active : ""} onClick={() => { setIsMenuOpen(false); }} onMouseEnter={prefetchExplore}>
                <Compass size={22} weight={isActive("/explore") ? "fill" : "bold"} />
                <span>Khám phá</span>
              </Link>
              <Link to="/sample" className={isActive("/sample") ? styles.active : ""} onClick={() => setIsMenuOpen(false)}>
                < BookOpen size={22} weight={isActive("/sample") ? "fill" : "bold"} />
                <span>Lịch trình mẫu</span>
              </Link>
              <Link to="/news" className={isActive("/news") ? styles.active : ""} onClick={() => setIsMenuOpen(false)}>
                <Newspaper size={22} weight={isActive("/news") ? "fill" : "bold"} />
                <span>Tin tức</span>
              </Link>
              <Link to="/review" className={isActive("/review") ? styles.active : ""} onClick={() => setIsMenuOpen(false)}>
                <Star size={22} weight={isActive("/review") ? "fill" : "bold"} />
                <span>Đánh giá</span>
              </Link>
            </nav>
            <div className={styles.mobileAuthActions}>
              {isLoggedIn ? (
                <div className={styles.mobileAccountBox}>
                  <div className={styles.accountLabel}>TÀI KHOẢN</div>
                  <Link to="/profile" className={styles.mobileMenuItem} onClick={() => setIsMenuOpen(false)}>
                    <UserCircle size={22} weight="bold" /> <span>Trang cá nhân</span>
                  </Link>
                  <Link to="/dashboard" className={styles.mobileMenuItem} onClick={() => setIsMenuOpen(false)}>
                    <MapTrifoldIcon size={22} weight="bold" /> <span>Lịch trình của tôi</span>
                  </Link>
                  {hasRole("PARTNER") && (
                    <a href={PARTNER_PORTAL_URL} className={styles.mobileMenuItem} onClick={() => setIsMenuOpen(false)} target="_blank" rel="noopener noreferrer">
                      <Storefront size={22} weight="bold" /> <span>Cổng đối tác</span>
                    </a>
                  )}
                  {hasRole("ADMIN") && (
                    <a href={ADMIN_PORTAL_URL} className={styles.mobileMenuItem} onClick={() => setIsMenuOpen(false)} target="_blank" rel="noopener noreferrer">
                      <ShieldCheck size={22} weight="bold" /> <span>Quản trị hệ thống</span>
                    </a>
                  )}
                  <a href="/" onClick={(e) => { handleLogOut(e); setIsMenuOpen(false); }} className={`${styles.mobileMenuItem} ${styles.logout}`}>
                    <SignOut size={22} weight="bold" /> <span>Đăng xuất</span>
                  </a>
                </div>
              ) : (
                <div className={styles.mobileAuthBtns}>
                  <Link to="/auth" className={styles.mobileLoginBtn} onClick={() => setIsMenuOpen(false)}>Đăng nhập</Link>
                  <Link to="/auth" className={styles.mobileJoinBtn} onClick={() => setIsMenuOpen(false)}>Bắt đầu ngay</Link>
                </div>
              )}
            </div>
            <div className={styles.drawerFooter}>
              <p className={styles.footerLabel}>THEO DÕI CHÚNG TÔI</p>
              <div className={styles.socialGrid}>
                <a href="#"><FacebookLogo size={24} weight="fill" /></a>
                <a href="#"><InstagramLogo size={24} weight="fill" /></a>
                <a href="#"><YoutubeLogo size={24} weight="fill" /></a>
              </div>
              <div className={styles.footerCopy}>© 2024 TravelAi. All rights reserved.</div>
            </div>
          </div>
        </div>
        {isMenuOpen && <div className={styles.menuOverlay} onClick={() => setIsMenuOpen(false)} />}
      </div>
    </header>
  );
};

export default Navbar;
