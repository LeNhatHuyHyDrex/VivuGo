import { Link } from "react-router-dom";
import styles from "./NotFound.module.scss";

const NotFound = () => (
  <main className={styles.page}>
    <p className={styles.code}>404</p>
    <h1>Không tìm thấy trang</h1>
    <p className={styles.desc}>Đường dẫn bạn mở không tồn tại hoặc đã được chuyển đi nơi khác.</p>
    <Link to="/" className={styles.btn}>Về trang chủ</Link>
  </main>
);

export default NotFound;
