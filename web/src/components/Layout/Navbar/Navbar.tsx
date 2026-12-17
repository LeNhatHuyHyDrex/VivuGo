import React, { useState, useEffect, useCallback } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  Sparkle,
  CaretDown,
  UserCircle,
  MapTrifoldIcon, ForkKnifeIcon,
  SignOut,
  List,
  X,
  House,
  Bed,
  Compass,
  BookOpen,
  Newspaper,
  Star,
  FacebookLogo,
  InstagramLogo,
  YoutubeLogo,
  ShieldCheck,
  Storefront,
  Sun,
  Moon,
  CreditCard,
} from "@phosphor-icons/react";
import { toast } from "react-toastify";
import styles from "./Navbar.module.scss";
import { logo } from "../../../assets/images/img";
import { getCache, setCache } from "../../../utils/DataCache";
import {
  fetchExploreCatalog,
  type ExploreCatalogItem,
} from "../../../services/exploreCatalogService";
import { useTheme } from "../../../context/ThemeContext";
import { useSession } from "../../../context/SessionContext";
import { useSiteSettings } from "../../../context/SiteSettingsContext";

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
  const site = useSiteSettings();
  const { theme, toggleTheme } = useTheme();
  const themeLabel = theme === "dark" ? "Chuyển sang chế độ sáng" : "Chuyển sang chế độ tối";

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

  const prefetchExplore = useCallback(async () => {
    const cacheKey = "explore-catalog-all--all";
    if (getCache(cacheKey)) return;

    try {
      const catalogItems = await fetchExploreCatalog({ limit: 100 });
      setCache(cacheKey, catalogItems);

      // Keep category cache keys compatible with the existing Explore cache.
      const byType: Record<"bed" | "food" | "pin", ExploreCatalogItem[]> = {
        bed: catalogItems.filter((item) => item.type === "bed"),
        food: catalogItems.filter((item) => item.type === "food"),
        pin: catalogItems.filter((item) => item.type === "pin"),
      };
      setCache("explore-bed--all", byType.bed);
      setCache("explore-food--all", byType.food);
      setCache("explore-pin--all", byType.pin);
    } catch (error) {
      // Prefetch is only a navigation optimization; it must never affect the page.
      console.warn("Prefetch failed:", error);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void prefetchExplore();
    }, 6000);
    return () => clearTimeout(timer);
  }, [prefetchExplore]);

  // Ẩn nút chat nổi khi ngăn kéo menu đang mở để không che nội dung.
  useEffect(() => {
    document.body.classList.toggle("nav-drawer-open", isMenuOpen);
    return () => document.body.classList.remove("nav-drawer-open");
  }, [isMenuOpen]);

  const here = `${location.pathname}${location.search}${location.hash}`;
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

  return (
    <header className={`${styles.navbar} ${isScrolled ? styles.scrolled : ""}`} data-aos="fade-down" data-aos-duration="800">
      <div className={styles.navContainer}>
        <Link to="/" className={styles.logo}>
          <div className={styles.logoIcon}>
            <img src={site.logoUrl || logo} alt={site.siteName} className={styles.logoImg} />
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
          <Link to="/planner" className={isActive("/planner") ? styles.active : ""}>
            Lên lịch AI
          </Link>
          <Link to="/sample" className={isActive("/sample") ? styles.active : ""}>
            Lịch trình mẫu
          </Link>
          <Link to="/news" className={isActive("/news") ? styles.active : ""}>
            Tin tức
          </Link>
          <Link to="/review" className={isActive("/review") ? styles.active : ""}>
            Cộng đồng
          </Link>
        </nav>

        <div className={styles.navActions}>
          <button type="button" className={styles.themeToggle} onClick={toggleTheme} aria-label={themeLabel} title={themeLabel}>
            {theme === "dark" ? <Sun size={20} weight="bold" /> : <Moon size={20} weight="bold" />}
          </button>
        
          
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
                <Link to="/bookings" className={styles.dropdownItem}>
                  <CreditCard size={20} /> Đặt phòng của tôi
                </Link>
                <Link to="/profile?tab=reservations" className={styles.dropdownItem}>
                  <ForkKnifeIcon size={20} /> Đặt bàn của tôi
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
                  <Sparkle size={20} /> Lịch trình mẫu
                </Link>
                <div className={styles.dropdownDivider}></div>
                <a href="/" onClick={handleLogOut} className={styles.logoutItem}>
                  <SignOut size={20} /> Đăng xuất
                </a>
              </div>
            </div>
          ) : (
            <div className={styles.authGroup}>
              <Link to="/auth" state={{ from: here }} className={styles.loginBtn}>Đăng nhập</Link>
              <Link to="/auth" state={{ from: here }} className={styles.ctaBtn}>Bắt đầu ngay</Link>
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
              <button type="button" className={styles.themeToggle} onClick={toggleTheme} aria-label={themeLabel}>
                {theme === "dark" ? <Sun size={22} weight="bold" /> : <Moon size={22} weight="bold" />}
              </button>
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
              <Link to="/stays" className={isActive("/stays") ? styles.active : ""} onClick={() => setIsMenuOpen(false)}>
                <Bed size={22} weight={isActive("/stays") ? "fill" : "bold"} />
                <span>Lưu trú</span>
              </Link>
              <Link to="/planner" className={isActive("/planner") ? styles.active : ""} onClick={() => setIsMenuOpen(false)}>
                <Sparkle size={22} weight={isActive("/planner") ? "fill" : "bold"} />
                <span>Lên lịch AI</span>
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
                <span>Cộng đồng</span>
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
                  <Link to="/bookings" className={styles.mobileMenuItem} onClick={() => setIsMenuOpen(false)}>
                    <CreditCard size={22} weight="bold" /> <span>Đặt phòng của tôi</span>
                  </Link>
                  <Link to="/profile?tab=reservations" className={styles.mobileMenuItem} onClick={() => setIsMenuOpen(false)}>
                    <ForkKnifeIcon size={22} weight="bold" /> <span>Đặt bàn của tôi</span>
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
                  <Link to="/auth" state={{ from: here }} className={styles.mobileLoginBtn} onClick={() => setIsMenuOpen(false)}>Đăng nhập</Link>
                  <Link to="/auth" state={{ from: here }} className={styles.mobileJoinBtn} onClick={() => setIsMenuOpen(false)}>Bắt đầu ngay</Link>
                </div>
              )}
            </div>
            <div className={styles.drawerFooter}>
              <p className={styles.footerLabel}>THEO DÕI CHÚNG TÔI</p>
              <div className={styles.socialGrid}>
                {site.socialLinks.facebook && <a href={site.socialLinks.facebook} target="_blank" rel="noreferrer" aria-label="Facebook"><FacebookLogo size={24} weight="fill" /></a>}
                {site.socialLinks.instagram && <a href={site.socialLinks.instagram} target="_blank" rel="noreferrer" aria-label="Instagram"><InstagramLogo size={24} weight="fill" /></a>}
                {site.socialLinks.youtube && <a href={site.socialLinks.youtube} target="_blank" rel="noreferrer" aria-label="YouTube"><YoutubeLogo size={24} weight="fill" /></a>}
              </div>
              <div className={styles.footerCopy}>{site.copyright || `© ${new Date().getFullYear()} ${site.siteName}.`}</div>
            </div>
          </div>
        </div>
        {isMenuOpen && <div className={styles.menuOverlay} onClick={() => setIsMenuOpen(false)} />}
      </div>
    </header>
  );
};

export default Navbar;
