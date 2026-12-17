import React, { useState, useEffect } from "react";
import { Star, MapPin, Quotes } from "phosphor-react";
import { Link } from "react-router-dom";
import styles from "./Testimonials.module.scss";
import Marquee from "../../../../components/Ui/Marquee/Marquee";
import {
  getTestimonials,
  type TestimonialItem,
} from "../../../../services/testimonialService";
import StatusState from "../../../../components/Ui/StatusState/StatusState";

const TestimonialCard: React.FC<{ rev: TestimonialItem }> = ({ rev }) => {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className={styles.testimonialCard}>
      <div className={styles.cardHeader}>
        <div className={styles.headerLeft}>
          {rev.provinceName && (
            <span className={styles.location}>
              <MapPin size={10} weight="fill" />
              {rev.provinceName}
            </span>
          )}
        </div>
        
        <div className={styles.serviceTag}>
          <span className={styles.serviceName}>
            {rev.nameService || "VivuGo"}
          </span>
        </div>

        <div className={styles.stars}>
          {[...Array(5)].map((_, i) => (
            <Star key={i} weight={i < Math.round(rev.rating ?? 5) ? "fill" : "regular"} />
          ))}
        </div>
      </div>

      <div className={styles.cardBody}>
        <Quotes size={32} weight="fill" className={styles.quoteIcon} />
        <p className={styles.reviewText}>"{rev.text}"</p>
      </div>

      <div className={styles.userInfo}>
        <div
          className={`${styles.avatar} ${
            styles[rev.color as keyof typeof styles] || ""
          }`}
        >
          {rev.avatarUrl && !imgFailed ? (
            <img 
              src={rev.avatarUrl} 
              alt={rev.name} 
              loading="lazy"
              style={{ width: '100%', height: '100%', borderRadius: '50%', objectFit: 'cover' }}
              onError={() => setImgFailed(true)}
            />
          ) : (
            <span>{rev.initial}</span>
          )}
        </div>
        <div className={styles.userText}>
          <h4>{rev.name}</h4>
          <div className={styles.userMeta}>
            <span className={styles.role}>{rev.role}</span>
          </div>
        </div>
      </div>
    </div>
  );
};

const Testimonials: React.FC = () => {
  const [reviews, setReviews] = useState<TestimonialItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<boolean>(false);

  const fetchData = async () => {
    try {
      setLoading(true);
      setError(false);
      // Lấy nhiều đánh giá hơn để chạy marquee mượt hơn (ví dụ 20 cái)
      const res = await getTestimonials();
      if (res && res.data && res.data.status === 200) {
        const paginatedData = res.data.data;
        if (paginatedData) {
          setReviews(paginatedData.content || []);
        }
      }
    } catch (error) {
      console.error("Error fetching testimonials:", error);
      setReviews([]);
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Two rows only once there is enough feedback; otherwise one row so no marquee renders empty.
  const twoRows = reviews.length >= 6;
  const firstColumn = twoRows ? reviews.slice(0, Math.ceil(reviews.length / 2)) : reviews;
  const secondColumn = twoRows ? reviews.slice(Math.ceil(reviews.length / 2)) : [];

  return (
    <section className={styles.testimonials} id="testimonials-section">
      <div className={styles.container}>
        <div data-aos="fade-up">
          <h2 className={styles.sectionTitle}>
            Khách hàng <span className={styles.gradientText}>Nói gì?</span>
          </h2>
          <p className={styles.sectionDescription}>
            Chia sẻ của người dùng VivuGo sau khi dùng ứng dụng cho chuyến đi.
          </p>
        </div>

        <div className={styles.marqueeWrapper}>
          {loading ? (
            <div className={styles.loadingWrapper}>
              <div className={styles.loadingSpinner}></div>
              <span>Đang tải đánh giá...</span>
            </div>
          ) : error ? (
            <StatusState 
              type="error" 
              title="Lỗi tải đánh giá"
              onRetry={() => fetchData()}
            />
          ) : reviews.length > 0 && reviews.length < 3 ? (
            // too few to scroll: a marquee would repeat the same review side by side
            <div className={styles.staticRow}>
              {reviews.map((rev) => (
                <TestimonialCard key={rev.id} rev={rev} />
              ))}
            </div>
          ) : reviews.length > 0 ? (
            <div className={styles.marqueeContent}>
              <Marquee pauseOnHover duration="40s" className={styles.marqueeRow}>
                {firstColumn.map((rev) => (
                  <TestimonialCard key={rev.id} rev={rev} />
                ))}
              </Marquee>
              {secondColumn.length > 0 && (
                <Marquee reverse pauseOnHover duration="45s" className={styles.marqueeRow}>
                  {secondColumn.map((rev) => (
                    <TestimonialCard key={rev.id} rev={rev} />
                  ))}
                </Marquee>
              )}
              
              <div className={styles.fadeLeft}></div>
              <div className={styles.fadeRight}></div>
            </div>
          ) : (
            <StatusState 
              type="empty" 
              title="Chưa có đánh giá nào từ cộng đồng"
              description="Hệ thống đang chờ đợi những chia sẻ đầu tiên của các bạn!"
            />
          )}
          {!loading && !error && (
            <p style={{ textAlign: "center", marginTop: 24 }}>
              <Link to="/review" style={{ color: "#20b2aa", fontWeight: 700 }}>
                Viết đánh giá của bạn →
              </Link>
            </p>
          )}
        </div>
      </div>
    </section>
  );
};

export default Testimonials;
