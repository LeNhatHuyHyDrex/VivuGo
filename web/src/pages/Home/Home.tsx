import React, { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import type { RootState } from "../../redux/store";
import flatpickr from "flatpickr";
import "flatpickr/dist/flatpickr.min.css";
// import { Vietnamese } from "flatpickr/dist/l10n/vn.js";
import styles from "./Home.module.scss";
import FeaturesMap from "./components/FeaturesMap/FeaturesMap";
import Timeline from "./components/Timeline/Timeline";
import WhyUs from "./components/WhyUs/WhyUs";
import ExpertItinerary from "./components/ExpertItinerary/ExpertItinerary";
import Testimonials from "./components/Testimonials/Testimonials";
import HighlightLocations from "./components/HighlightLocations/HighlightLocations";
import CTASection from "./components/CTASection/CTASection";
import Hero from "./components/Hero/Hero";
import Partners from "./components/Partners/Partners";
import ForYouSection from "../../components/ForYou/ForYouSection";
const Home: React.FC = () => {
  const { userInfo } = useSelector((state: RootState) => state.user);
  const [userName, setUserName] = useState<string | null>(null);

  useEffect(() => {
    flatpickr("#dates-input", {

      mode: "range",
      minDate: "today",
      dateFormat: "d/m/Y",
    });

    // Tên hiển thị lấy từ store phiên Firebase (không còn token localStorage).
    setUserName(userInfo?.fullName ?? null);
  }, [userInfo]);

  return (
    <div className={styles.home}>
      <div className={styles.main}>
        {/* Sticky Hero & Overlapping Section Wrapper */}
        <div className={styles.heroScrollWrapper}>
          <Hero userName={userName} />
          <ForYouSection />
          <section className={styles.timeline}>
            <Timeline />
          </section>
        </div>

        {/* Why Choose Us Section */}
        <section className={styles.whyUs}>
          <div className={styles.container}>
            <WhyUs />
          </div>
        </section>
        
        {/* expertItinerary */}
        <section className={styles.expertItinerary}>
          <div className={`${styles.container} ${styles.expertContainer}`}>
            <ExpertItinerary />
          </div>
        </section>

        {/* Features Section */}
        <section className={styles.features}>
          <div className={styles.container}>
            <FeaturesMap />
          </div>
        </section>
        {/* Highlight Locations */}
        <HighlightLocations
          titlePrimary="Gợi ý"
          titleHighlight="nổi bật"
          description="Khám phá những điểm đến được yêu thích nhất bởi cộng đồng."
        />

        {/* Testimonials Section */}
        <section className={styles.testimonials}>
          <div className={styles.container}>
            <Testimonials />
          </div>
        </section>

        {/* Partners Marquee Section */}
        <Partners />

        {/* Bottom CTA */}
        <section className={styles.ctaSection}>
          <div className={styles.container}>
            <CTASection />
          </div>
        </section>
      </div>
    </div>
  );
};

export default Home;
