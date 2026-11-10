import React from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useSession } from "../context/SessionContext";
import StatusState from "../components/Ui/StatusState/StatusState";

interface Props {
  children: React.ReactNode;
}

const PrivateRoute: React.FC<Props> = ({ children }) => {
  const { status, error, refresh } = useSession();
  const location = useLocation();

  if (status === "loading") {
    return (
      <div aria-live="polite" aria-busy="true" style={{ padding: "6rem 1rem", textAlign: "center", color: "var(--text-muted)" }}>
        Đang khôi phục phiên đăng nhập…
      </div>
    );
  }

  if (status === "error") {
    return (
      <div aria-live="assertive" style={{ maxWidth: 560, margin: "6rem auto", padding: "0 1rem" }}>
        <StatusState
          type="error"
          title="Không thể khôi phục phiên đăng nhập"
          description={error ?? undefined}
          retryLabel="Thử lại"
          onRetry={() => void refresh()}
        />
        <p style={{ textAlign: "center", marginTop: "1rem" }}>
          <a href={`/auth?next=${encodeURIComponent(location.pathname + location.search)}`}>Về trang đăng nhập</a>
        </p>
      </div>
    );
  }

  if (status !== "authenticated") {
    return <Navigate to="/auth" state={{ from: location }} replace />;
  }

  return <>{children}</>;
};

export default PrivateRoute;
