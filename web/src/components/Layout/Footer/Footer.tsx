import React from "react";
import { Link } from "react-router-dom";
import { logo } from "../../../assets/images/img";
import {
  FacebookLogo,
  InstagramLogo,
  YoutubeLogo,
  TiktokLogo,
  ChatCircleText,
  MapPin,
  PhoneCall,
  EnvelopeSimple,
  Clock,
} from "@phosphor-icons/react";
import styles from "./Footer.module.scss";
import { useSiteSettings } from "../../../context/SiteSettingsContext";

/** Footer content (description, contacts, socials, copyright) comes from Admin → Thương hiệu & nội dung. */
const Footer: React.FC = () => {
  const site = useSiteSettings();
  const socials = [
    { key: "facebook", url: site.socialLinks.facebook, icon: <FacebookLogo weight="fill" />, label: "Facebook" },
    { key: "instagram", url: site.socialLinks.instagram, icon: <InstagramLogo weight="fill" />, label: "Instagram" },
    { key: "youtube", url: site.socialLinks.youtube, icon: <YoutubeLogo weight="fill" />, label: "YouTube" },
    { key: "tiktok", url: site.socialLinks.tiktok, icon: <TiktokLogo weight="fill" />, label: "TikTok" },
    { key: "zalo", url: site.socialLinks.zalo, icon: <ChatCircleText weight="fill" />, label: "Zalo" },
  ].filter((s) => s.url);
  const contacts = [
    { icon: <MapPin weight="fill" />, text: site.address },
    { icon: <PhoneCall weight="fill" />, text: site.contactPhone, href: site.contactPhone ? `tel:${site.contactPhone.replace(/\s/g, "")}` : undefined },
    { icon: <EnvelopeSimple weight="fill" />, text: site.contactEmail, href: site.contactEmail ? `mailto:${site.contactEmail}` : undefined },
    { icon: <Clock weight="fill" />, text: site.workingHours },
  ].filter((c) => c.text);

  return (
    <footer className={styles.footer}>
      <div className={styles.footerContainer}>
        <div className={styles.footerGrid}>
          <div className={styles.footerCol} data-aos="fade-up" data-aos-delay="100">
            <Link to="/" className={styles.logo} title={`Trang chủ ${site.siteName}`} aria-label={`Quay về trang chủ ${site.siteName}`}>
              <div className={styles.logoIcon}>
                <img src={site.logoUrl || logo} alt={`${site.siteName} logo`} className={styles.logoImg} />
              </div>
            </Link>
            <p className={styles.footerDesc}>{site.footerDescription}</p>
            {socials.length > 0 && (
              <div className={styles.footerSocials}>
                {socials.map((s) => (
                  <a key={s.key} href={s.url} target="_blank" rel="noreferrer" className={styles.socialIcon} title={s.label} aria-label={`${site.siteName} trên ${s.label}`}>
                    {s.icon}
                  </a>
                ))}
              </div>
            )}
          </div>

          <div className={styles.footerCol} data-aos="fade-up" data-aos-delay="200">
            <h4 className={styles.footerHeading}>Khám phá</h4>
            <ul className={styles.footerLinksList}>
              <li><Link to="/planner">Lên lịch trình AI</Link></li>
              <li><Link to="/explore">Địa điểm nổi bật</Link></li>
              <li><Link to="/stays">Lưu trú</Link></li>
              <li><Link to="/sample">Lịch trình mẫu</Link></li>
              <li><Link to="/review">Cộng đồng chia sẻ</Link></li>
              <li><Link to="/news">Cẩm nang du lịch</Link></li>
            </ul>
          </div>

          <div className={styles.footerCol} data-aos="fade-up" data-aos-delay="300">
            <h4 className={styles.footerHeading}>Liên hệ</h4>
            <ul className={styles.footerContactList}>
              {contacts.length === 0 && <li><span>Thông tin liên hệ đang được cập nhật.</span></li>}
              {contacts.map((c, i) => (
                <li key={i}>
                  <div className={styles.contactIcon}>{c.icon}</div>
                  {c.href ? <a href={c.href}>{c.text}</a> : <span>{c.text}</span>}
                </li>
              ))}
            </ul>
          </div>

          <div className={styles.footerCol} data-aos="fade-up" data-aos-delay="400">
            <h4 className={styles.footerHeading}>Dành cho đối tác</h4>
            <p className={styles.footerDesc}>
              Bạn có khách sạn, homestay hay villa? Đăng ký làm đối tác để nhận đặt phòng trực tiếp từ du khách {site.siteName}.
            </p>
            <ul className={styles.footerLinksList}>
              <li><Link to="/partner">Trở thành đối tác</Link></li>
            </ul>
          </div>
        </div>

        <div className={styles.footerBottom}>
          <div className={styles.footerBottomContent}>
            <p>{site.copyright || `© ${new Date().getFullYear()} ${site.siteName}. Bảo lưu mọi quyền.`}</p>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
