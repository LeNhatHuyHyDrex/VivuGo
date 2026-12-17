import React from "react";
import {
  Cloud,
  Car,
  Compass,
  Sparkle,
  PlusCircle,
  Lightning,
} from "phosphor-react";
import { useNavigate } from "react-router-dom";
import styles from "./Sidebar.module.scss";
import type { Destination } from "../../../../services/destinationService";
import { isService } from "../../../../utils/places";

// Ticket and tour sellers are outside businesses: show how to reach them, never a made-up price.
const SellerContact: React.FC<{ data: Destination }> = ({ data }) => {
  const phone = data.description.match(/Điện thoại: ([+\d][\d ().-]{7,})/)?.[1].trim();
  const website = data.description.match(/Website: (https?:\/\/\S+)/)?.[1];
  const maps = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${data.name}, ${data.location}`)}`;
  return (
    <div className={styles.sidebarCard}>
      <div className={styles.widgetContent}>
        <h4>Đặt vé / đặt tour</h4>
        <p>VivuGo không bán vé này. Liên hệ trực tiếp nơi bán để hỏi giá và đặt chỗ.</p>
        {phone && <a className={styles.contactBtn} href={`tel:${phone.replace(/[^+\d]/g, "")}`}>Gọi {phone}</a>}
        {website && <a className={styles.contactBtn} href={website} target="_blank" rel="noopener noreferrer">Mở trang đặt chỗ</a>}
        <a className={styles.contactBtn} href={maps} target="_blank" rel="noopener noreferrer">Xem trên Google Maps</a>
      </div>
    </div>
  );
};

const Sidebar: React.FC<{ data: Destination }> = ({ data }) => {
  const navigate = useNavigate();

  // Chuyển sang trình lập lịch AI với điểm đến là thành phố của địa điểm này (nếu có).
  const planWithThisPlace = () => {
    const city = data.city?.trim() || data.name;
    navigate("/planner", {
      state: {
        destination: city,
        destinationName: city,
        suggestedPlace: data.name,
        searchAt: new Date().toISOString(),
      },
    });
  };

  return (
    <aside className={styles.destRight}>
      <div className={styles.stickySidebar} data-aos="fade-left">
        {isService(data.name) && <SellerContact data={data} />}

        {/* Map Widget */}
        <div className={`${styles.sidebarCard} ${styles.mapCardWidget}`}>
          <div className={styles.widgetMapImg}>
            <iframe
              title="Destination Map"
              width="100%"
              height="160"
              style={{ border: 0 }}
              loading="lazy"
              src={data.locationRaw
                ? `https://maps.google.com/maps?q=${encodeURIComponent(data.locationRaw)}&t=&z=13&ie=UTF8&iwloc=&output=embed`
                : undefined}
            ></iframe>
          </div>
          <div className={styles.widgetContent}>
            <h4>Vị trí & Thời tiết</h4>
            <ul className={styles.widgetList}>
              <li>
                <Cloud weight="fill" color="#33d7d1" />
                <span>{data.weatherCurrent.temp > 0 ? `${data.weatherCurrent.temp}°C, ` : ""}{data.weatherCurrent.description}</span>
              </li>
              <li>
                <Car weight="fill" color="#33d7d1" />
                <span>{data.distance}</span>
              </li>
              <li>
                <Compass weight="fill" color="#33d7d1" />
                <span>{data.coordinates.lat !== null && data.coordinates.lng !== null
                  ? `Tọa độ: ${data.coordinates.lat}, ${data.coordinates.lng}`
                  : "Tọa độ đang cập nhật"}</span>
              </li>
            </ul>
          </div>
        </div>

        {/* AI Action Card */}
        <div className={`${styles.sidebarCard} ${styles.actionCardWidget}`}>
          <div className={styles.actionHeader}>
            <Sparkle weight="fill" color="#fff" />
            <h4>Tạo lịch trình với AI</h4>
          </div>
          <p>
            AI sẽ giúp bạn tạo lịch trình chi tiết cho chuyến đi tại
            <strong> {data.name} </strong> chỉ trong vài giây.
          </p>
          <button
            className={styles.btnAddTrip}
            onClick={planWithThisPlace}
          >
            <PlusCircle size={20} weight="bold" /> Thêm vào lịch trình
          </button>
          <div className={styles.actionFooter}>
            <span>
              <Lightning size={14} weight="fill" /> {data.name} sẽ được gợi ý cho AI
            </span>
          </div>
        </div>
      </div>
    </aside>
  );
};

export default Sidebar;
