import React from "react";
import { MagnifyingGlass, Plus, List } from "@phosphor-icons/react";
import styles from "./TopBar.module.scss";
import { useNavigate } from "react-router-dom";

const TopBar: React.FC = () => {
  const navigate = useNavigate();
  return (
    <header className={styles.topBar}>
      <div className={styles.leftActions}>
        <div className={styles.searchBox}>
          <MagnifyingGlass size={20} weight="bold" />
          <input type="text" placeholder="Tìm kiếm hành trình, địa điểm..." />
        </div>
      </div>

      <div className={styles.topbarActions}>
        <button type="button" className={styles.btnCreate} onClick={() => navigate("/planner")}>
          <Plus size={20} weight="bold" />
          <span>Tạo mới</span>
        </button>
      </div>
    </header>
  );
};

export default TopBar;
