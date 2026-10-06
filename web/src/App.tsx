import { lazy, Suspense, useEffect, useState } from "react";
import "./App.css";
import { Routes, Route, useNavigate } from "react-router-dom";
import { Bounce, ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import "./components/styles/toast.scss";
import NProgress from "nprogress";
import "nprogress/nprogress.css";

// Layout & Components
import Layout from "./components/Layout/Layout";
import AIChatBox from "./components/Ui/AIChatBox/AIChatBox";
import PrivateRoute from "./routes/PrivateRoute";
import PreferenceModal from "./components/Modals/PreferenceModal/PreferenceModal";
import { useSession } from "./context/SessionContext";

// Lazy loading pages
const Home = lazy(() => import("./pages/Home/Home"));
const Auth = lazy(() => import("./pages/Auth/Auth"));
const Explore = lazy(() => import("./pages/Explore/Explore"));
const Review = lazy(() => import("./pages/Review/Review"));
const SampleItinerary = lazy(() => import("./pages/SampleItinerary/SampleItinerary"));
const DestinationDetail = lazy(() => import("./pages/DestinationDetail/DestinationDetail"));
const News = lazy(() => import("./pages/News/News"));
const NewsDetail = lazy(() => import("./pages/NewsDetail/NewsDetail"));
const Dashboard = lazy(() => import("./pages/Dashboard/Dashboard"));
const Planner = lazy(() => import("./pages/Planner/Planner"));
const Profile = lazy(() => import("./pages/Profile/Profile"));
const Admin = lazy(() => import("./pages/Admin/AdminDashboard"));
const ForgotPassword = lazy(() => import("./pages/Auth/ForgotPassword/ForgotPassword"));
const ItineraryDetail = lazy(() => import("./pages/ItineraryDetail/ItineraryDetail"));
const NearbyServiceDetail = lazy(() => import("./pages/NearbyServiceDetail/NearbyServiceDetail"));
const NearbyServices = lazy(() => import("./pages/NearbyServices/NearbyServices"));
const Stays = lazy(() => import("./pages/Stays/Stays"));

// Component để quản lý NProgress khi chuyển trang
const SuspenseLayout = ({ children }: { children: React.ReactNode }) => {
  useEffect(() => {
    NProgress.start();
    return () => {
      NProgress.done();
    };
  }, []);

  return <>{children}</>;
};

function App() {
  const [showPreferenceModal, setShowPreferenceModal] = useState(false);
  const navigate = useNavigate();
  const { status, user, preferences, refresh } = useSession();

  useEffect(() => {
    if (status !== "authenticated" || !user || !preferences) return;

    // Preferences are backend-owned. A local dismissal is only a UI convenience for this device.
    const hasPreferences =
      preferences.travelStyles.length > 0 ||
      preferences.dietary.length > 0 ||
      preferences.preferredTransport.length > 0 ||
      Boolean(preferences.budgetLevel);
    const dismissed = localStorage.getItem("vivugo.preferencePromptDismissed") === "true";

    if (hasPreferences || dismissed) return;

    const timer = window.setTimeout(() => setShowPreferenceModal(true), 2000);
    return () => window.clearTimeout(timer);
  }, [preferences, status, user]);

  const handlePreferenceComplete = async () => {
    setShowPreferenceModal(false);
    localStorage.removeItem("vivugo.preferencePromptDismissed");
    await refresh();
    navigate("/");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handlePreferenceClose = () => {
    setShowPreferenceModal(false);
    localStorage.setItem("vivugo.preferencePromptDismissed", "true");
  };

  return (
    <>
      <Suspense fallback={<SuspenseLayout>{null}</SuspenseLayout>}>
        <Routes>
          {/* Group 1: Các trang có Navbar/Footer thông qua Layout */}
          <Route element={<Layout />}>
            <Route path="/" element={<Home />} />
            <Route
              path="/review"
              element={
                <PrivateRoute>
                  <Review />
                </PrivateRoute>
              }
            />
            <Route path="/attraction/:id" element={<DestinationDetail />} />
            <Route path="/hotel/:id" element={<DestinationDetail />} />
            <Route path="/restaurant/:id" element={<DestinationDetail />} />
            <Route path="/explore" element={<Explore />} />
            <Route path="/stays" element={<Stays />} />
            <Route path="/sample" element={<SampleItinerary />} />
            <Route path="/news" element={<News />} />
            <Route path="/news/:id" element={<NewsDetail />} />
            <Route path="/nearby-service/:id" element={<NearbyServiceDetail />} />
            <Route path="/nearby-services/:type/:id" element={<NearbyServices />} />
            <Route
              path="/planner"
              element={
                <PrivateRoute>
                  <Planner />
                </PrivateRoute>
              }
            />
            <Route
              path="/profile"
              element={
                <PrivateRoute>
                  <Profile />
                </PrivateRoute>
              }
            />
            <Route path="*" element={<div>404 Not Found</div>} />
          </Route>

          {/* Group 2: Trang Auth thường không dùng chung Layout với Navbar */}
          <Route path="/auth" element={<Auth />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route
            path="/dashboard"
            element={
              <PrivateRoute>
                <Dashboard />
              </PrivateRoute>
            }
          />
          <Route
            path="/admin"
            element={
              <PrivateRoute>
                <Admin />
              </PrivateRoute>
            }
          />
          <Route
            path="/itinerary-detail/:id?"
            element={
              <PrivateRoute>
                <ItineraryDetail />
              </PrivateRoute>
            }
          />
        </Routes>
      </Suspense>

      <ToastContainer
        position="top-right"
        autoClose={5000}
        hideProgressBar={false}
        style={{ zIndex: 99999 }}
        newestOnTop={false}
        closeOnClick={false}
        rtl={false}
        pauseOnFocusLoss
        draggable
        pauseOnHover
        theme="light"
        transition={Bounce}
      />
      <AIChatBox />
      {showPreferenceModal && user && (
        <PreferenceModal
          userId={user.id}
          onClose={handlePreferenceClose}
          onComplete={handlePreferenceComplete}
        />
      )}
    </>
  );
}

export default App;

