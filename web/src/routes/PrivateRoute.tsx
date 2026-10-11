import React from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useSession } from "../context/SessionContext";

interface Props {
  children: React.ReactNode;
}

const PrivateRoute: React.FC<Props> = ({ children }) => {
  const { status, error, refresh } = useSession();
  const location = useLocation();

  if (status === "loading") {
    return <div aria-live="polite">Đang khôi phục phiên đăng nhập…</div>;
  }

  if (status === "error") {
    return (
      <div aria-live="assertive">
        <p>Không thể khôi phục phiên đăng nhập{error ? `: ${error}` : "."}</p>
        <div>
          <button type="button" onClick={() => void refresh()}>
            Thử lại
          </button>{" "}
          <button type="button" onClick={() => (window.location.href = "/auth")}>
            Về trang đăng nhập
          </button>
        </div>
      </div>
    );
  }

  if (status !== "authenticated") {
    return <Navigate to="/auth" state={{ from: location }} replace />;
  }

  return <>{children}</>;
};

export default PrivateRoute;
