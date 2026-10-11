import React from 'react';
import styles from './Partners.module.scss';

// Nguồn dữ liệu & hạ tầng có thật đang chạy trong hệ thống (không phải đối tác thương mại).
const PARTNERS = [
  { id: 1, name: 'Google Maps', desc: 'Dữ liệu địa điểm, đánh giá và hình ảnh' },
  { id: 2, name: 'SerpApi', desc: 'Tìm kiếm địa điểm theo thời gian thực' },
  { id: 3, name: 'Cloudinary', desc: 'Lưu trữ và phân phối hình ảnh' },
  { id: 4, name: 'Firebase', desc: 'Đăng nhập và quản lý phiên' },
  { id: 5, name: 'OpenStreetMap', desc: 'Bản đồ nền và tính quãng đường' },
  { id: 6, name: 'Open-Meteo', desc: 'Dự báo thời tiết theo địa điểm' },
];

const Partners: React.FC = () => {
  // Double the list for a seamless loop
  const displayPartners = [...PARTNERS, ...PARTNERS, ...PARTNERS];

  return (
    <div className={styles.partnersSection}>
      <div className={styles.container}>
        <div className={styles.titleWrapper} data-aos="fade-up">
          <span className={styles.subtitle}>NGUỒN DỮ LIỆU & HẠ TẦNG</span>
          <h2 className={styles.title}>Vận hành bằng dữ liệu thật</h2>
        </div>
        
        <div className={styles.marqueeWrapper}>
          <div className={styles.marquee}>
            {displayPartners.map((partner, index) => (
              <div key={`${partner.id}-${index}`} className={styles.partnerLogo}>
                <div className={styles.logoWrapper}>
                  <span className={styles.logoInitial} aria-hidden="true">
                    {partner.name.charAt(0)}
                  </span>
                  <span>{partner.name}</span>
                  
                  {/* Tooltip */}
                  <div className={styles.tooltip}>
                    <strong>{partner.name}</strong>
                    <p>{partner.desc}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Partners;
