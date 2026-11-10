import React from "react";
import styles from "./DestTabs.module.scss";

interface DestTabsProps {
  activeTab: string;
  onTabChange: (tabId: string) => void;
  /** Ẩn tab "Dịch vụ" (dịch vụ lân cận chưa có API). */
  hideServices?: boolean;
}

const DestTabs: React.FC<DestTabsProps> = ({ activeTab, onTabChange, hideServices }) => {
  const tabs = [
    { id: "overview", label: "Tổng quan" },
    { id: "services", label: "Dịch vụ" },
    { id: "reviews", label: "Đánh giá" },
    { id: "tips", label: "Mẹo du lịch" },
  ].filter((tab) => !(hideServices && tab.id === "services"));

  return (
    <div className={styles.destTabs}>
      {tabs.map((tab) => (
        <button
          key={tab.id}
          // Class active sẽ kích hoạt thuộc tính ::after trong CSS
          className={`${styles.tabBtn} ${activeTab === tab.id ? styles.active : ""}`}
          onClick={() => onTabChange(tab.id)}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
};

export default DestTabs;
