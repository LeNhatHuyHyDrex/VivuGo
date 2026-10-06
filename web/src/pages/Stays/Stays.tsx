import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { MagnifyingGlass, WarningCircle, Bed } from "@phosphor-icons/react";
import styles from "./Stays.module.scss";
import TravelCard from "../Explore/components/TravelCard/TravelCard";
import {
  accommodationLabel,
  searchStays,
  type StayItem,
} from "../../services/staysService";

const ACCOMMODATION_TYPES = [
  { value: "", label: "Tất cả" },
  { value: "HOTEL", label: "Khách sạn" },
  { value: "HOMESTAY", label: "Homestay" },
  { value: "VILLA", label: "Villa" },
  { value: "RESORT", label: "Resort" },
  { value: "HOSTEL", label: "Nhà nghỉ" },
  { value: "APARTMENT", label: "Căn hộ" },
  { value: "GUESTHOUSE", label: "Guesthouse" },
];

const Stays: React.FC = () => {
  const navigate = useNavigate();
  const [term, setTerm] = useState("");
  const [city, setCity] = useState("");
  const [accommodationType, setAccommodationType] = useState("");
  const [bookableOnly, setBookableOnly] = useState(false);
  const [stays, setStays] = useState<StayItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [hasSearched, setHasSearched] = useState(false);

  const load = useCallback(async () => {
    setIsLoading(true);
    setError("");
    try {
      const items = await searchStays({
        q: term || undefined,
        city: city || undefined,
        accommodationType: accommodationType || undefined,
        bookableOnly,
      });
      setStays(items);
      setHasSearched(true);
    } catch {
      setError("Không thể tải danh sách chỗ ở. Vui lòng thử lại sau.");
    } finally {
      setIsLoading(false);
    }
  }, [term, city, accommodationType, bookableOnly]);

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accommodationType, bookableOnly]);

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    void load();
  }

  const hasDiscovery = stays.some((item) => item.bookability === "DISCOVERY_ONLY");

  return (
    <div className={styles.staysPage}>
      <section className={styles.hero}>
        <motion.h1
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          Tìm chỗ ở cho chuyến đi
        </motion.h1>
        <motion.p
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.08 }}
        >
          Khách sạn, homestay, villa, resort… Nơi có thể đặt trực tiếp trên VivuGo
          được đối tác xác thực và có phòng thật theo ngày.
        </motion.p>

        <form className={styles.searchBar} onSubmit={handleSubmit}>
          <input
            type="text"
            placeholder="Tên chỗ ở, địa điểm…"
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            aria-label="Tìm chỗ ở"
          />
          <input
            type="text"
            placeholder="Thành phố (VD: Đà Nẵng)"
            value={city}
            onChange={(event) => setCity(event.target.value)}
            aria-label="Thành phố"
          />
          <button type="submit" className={styles.searchButton} disabled={isLoading}>
            <MagnifyingGlass size={18} weight="bold" />
            {isLoading ? "Đang tìm…" : "Tìm kiếm"}
          </button>
        </form>

        <label className={styles.bookableToggle}>
          <input
            type="checkbox"
            checked={bookableOnly}
            onChange={(event) => setBookableOnly(event.target.checked)}
            aria-label="Chỉ hiển thị nơi có thể đặt trực tiếp"
          />
          <span>
            Chỉ hiển thị nơi <strong>có thể đặt trực tiếp</strong> trên VivuGo
          </span>
        </label>

        <div className={styles.typeChips}>
          {ACCOMMODATION_TYPES.map((type) => (
            <button
              key={type.value}
              type="button"
              className={`${styles.chip} ${accommodationType === type.value ? styles.chipActive : ""}`}
              onClick={() => setAccommodationType(type.value)}
            >
              {type.label}
            </button>
          ))}
        </div>
      </section>

      {!bookableOnly && hasDiscovery && (
        <div className={styles.discoveryNotice}>
          <div className={styles.noticeCard}>
            <WarningCircle size={20} weight="fill" />
            <span>
              Một số kết quả chỉ mang tính <strong>tham khảo</strong> từ nguồn dữ liệu
              bên ngoài — chưa hỗ trợ đặt trực tiếp trên VivuGo. Chỉ các chỗ ở có nhãn
              &quot;Đặt được&quot; mới nhận giữ phòng và thanh toán trên nền tảng.
            </span>
          </div>
        </div>
      )}

      {isLoading ? (
        <div className={styles.skeletonGrid} aria-busy="true">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className={styles.skeletonCard} />
          ))}
        </div>
      ) : (
        <section className={styles.results} aria-label="Kết quả chỗ ở">
          {error ? (
            <div className={styles.empty}>
              <h3>Có lỗi xảy ra</h3>
              <p>{error}</p>
            </div>
          ) : stays.length === 0 ? (
            <div className={styles.empty}>
              <Bed size={40} weight="light" />
              <h3 style={{ marginTop: "0.8rem" }}>
                {hasSearched ? "Không tìm thấy chỗ ở phù hợp" : "Bắt đầu tìm kiếm"}
              </h3>
              <p>
                Thử từ khóa khác, bỏ bớt bộ lọc, hoặc tắt chế độ &quot;chỉ đặt trực
                tiếp&quot; để xem thêm gợi ý tham khảo.
              </p>
            </div>
          ) : (
            stays.map((stay, index) => (
              <motion.div
                key={stay.id}
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: Math.min(index * 0.05, 0.4) }}
              >
                <TravelCard
                  image={stay.image}
                  title={stay.name}
                  rating={stay.ratingAvg}
                  location={[stay.addressLine, stay.city].filter(Boolean).join(", ")}
                  description={`${accommodationLabel(stay.accommodationType)}${stay.bookable ? " · Đặt được trực tiếp" : " · Chỉ tham khảo"}`}
                  onDetail={() => navigate(stay.detailHref)}
                />
              </motion.div>
            ))
          )}
        </section>
      )}
    </div>
  );
};

export default Stays;
