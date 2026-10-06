import React from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useSession } from "../context/SessionContext";

interface Props {
  children: React.ReactNode;
}

const PrivateRoute: React.FC<Props> = ({ children }) => {
  const { status } = useSession();
  const location = useLocation();

  if (status === "loading") {
    return <div aria-live="polite">Đang khôi phục phiên đăng nhập…</div>;
  }

  if (status !== "authenticated") {
    return <Navigate to="/auth" state={{ from: location }} replace />;
  }

  return <>{children}</>;
};

export default PrivateRoute;
