import { lazy, Suspense, useEffect, useState } from "react";
import "./App.css";
import { Routes, Route, Navigate, useNavigate } from "react-router-dom";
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
import { useSiteSettings } from "./context/SiteSettingsContext";
import { useTheme } from "./context/ThemeContext";
import { setInteractionSignedIn } from "./services/interactionLogger";

// A page chunk can go stale after a deploy or a dev re-optimize; reload once instead of rendering blank.
const pageLoaders: Array<() => Promise<unknown>> = [];
function page<T extends React.ComponentType<any>>(loader: () => Promise<{ default: T }>) {
  pageLoaders.push(loader);
  const key = "vivugo-chunk-reload";
  return lazy(() =>
    loader().then((mod) => {
      try { sessionStorage.removeItem(key); } catch { /* ignore */ }
      return mod;
    }, (error) => {
      try {
        if (!sessionStorage.getItem(key)) {
          sessionStorage.setItem(key, "1");
          window.location.reload();
          return new Promise<{ default: T }>(() => undefined);
        }
        sessionStorage.removeItem(key);
      } catch {
        // storage unavailable: surface the error
      }
      throw error;
    }),
  );
}

// Lazy loading pages
const Home = lazy(() => import("./pages/Home/Home"));
const Auth = page(() => import("./pages/Auth/Auth"));
const DemoPay = page(() => import("./pages/DemoPay/DemoPay"));
const Explore = page(() => import("./pages/Explore/Explore"));
const Review = page(() => import("./pages/Review/Review"));
const SampleItinerary = page(() => import("./pages/SampleItinerary/SampleItinerary"));
const DestinationDetail = page(() => import("./pages/DestinationDetail/DestinationDetail"));
const News = page(() => import("./pages/News/News"));
const NewsDetail = page(() => import("./pages/NewsDetail/NewsDetail"));
const Dashboard = page(() => import("./pages/Dashboard/Dashboard"));
const Planner = page(() => import("./pages/Planner/Planner"));
const Profile = page(() => import("./pages/Profile/Profile"));
const ForgotPassword = page(() => import("./pages/Auth/ForgotPassword/ForgotPassword"));
const ItineraryDetail = page(() => import("./pages/ItineraryDetail/ItineraryDetail"));
const MyBookings = page(() => import("./pages/MyBookings/MyBookings"));
const Stays = page(() => import("./pages/Stays/Stays"));
const NotFound = page(() => import("./pages/NotFound/NotFound"));
const Partner = page(() => import("./pages/Partner/Partner"));
const PreferenceSurvey = page(() => import("./pages/PreferenceSurvey/PreferenceSurvey"));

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

// Once the first page is up, fetch the other page chunks in idle time so menu navigation is instant.
if (typeof window !== "undefined") {
  const warm = () => pageLoaders.forEach((load) => void load().catch(() => undefined));
  window.addEventListener("load", () => {
    if ("requestIdleCallback" in window) window.requestIdleCallback(warm, { timeout: 4000 });
    else setTimeout(warm, 2500);
  });
}

function App() {
  const [showPreferenceModal, setShowPreferenceModal] = useState(false);
  const navigate = useNavigate();
  const { status, user, preferences, refresh } = useSession();
  const { chatbotEnabled } = useSiteSettings();
  const { theme } = useTheme();

  useEffect(() => {
    setInteractionSignedIn(status === "authenticated");
  }, [status]);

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
            <Route path="/review" element={<Review />} />
            <Route path="/catalog/:slug" element={<DestinationDetail />} />
            <Route path="/attraction/:id" element={<Navigate to="/explore" replace />} />
            <Route path="/hotel/:id" element={<Navigate to="/explore" replace />} />
            <Route path="/restaurant/:id" element={<Navigate to="/explore" replace />} />
            <Route path="/explore" element={<Explore />} />
            <Route path="/stays" element={<Stays />} />
            <Route path="/partner" element={<Partner />} />
            <Route path="/sample" element={<SampleItinerary />} />
            <Route path="/news" element={<News />} />
            <Route path="/news/:id" element={<NewsDetail />} />
            <Route path="/nearby-service/:id" element={<Navigate to="/explore" replace />} />
            <Route path="/nearby-services/:type/:id" element={<Navigate to="/explore" replace />} />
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
            <Route
              path="/khao-sat-so-thich"
              element={
                <PrivateRoute>
                  <PreferenceSurvey />
                </PrivateRoute>
              }
            />
            <Route
              path="/bookings"
              element={
                <PrivateRoute>
                  <MyBookings />
                </PrivateRoute>
              }
            />
            <Route path="*" element={<NotFound />} />
          </Route>

          {/* Group 2: Trang Auth thường không dùng chung Layout với Navbar */}
          <Route path="/auth" element={<Auth />} />
          {/* Public: opened by scanning the demo QR with a phone that is not signed in. */}
          <Route path="/demo-pay/:id" element={<DemoPay />} />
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
        style={{ zIndex: 100001 }}
        newestOnTop={false}
        closeOnClick={false}
        rtl={false}
        pauseOnFocusLoss
        draggable
        pauseOnHover
        theme={theme}
        transition={Bounce}
      />
      {chatbotEnabled && <AIChatBox />}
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

