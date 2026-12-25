import React, { useState, useEffect, useCallback, lazy, Suspense } from "react";
import { BrowserRouter as Router, Routes, Route, Navigate, useNavigate, useLocation } from "react-router-dom";
import ErrorBoundary from "./components/ErrorBoundary";
import MainView from "./pages/MainView";
import { authService } from "./services/api";

const NeoPressDashboard = lazy(() => import("./pages/Dashboard"));
const Login = lazy(() => import("./pages/Login"));
const InfoPage = lazy(() => import("./pages/InfoPage"));

const ROUTE_SEO = {
  "/": {
    title: "NeoPress — Tunisia & World in Three Languages",
    description:
      "Read Tunisia and world news side by side in Arabic, French, and English with multi-source attribution and context on NeoPress.",
    robots: "index, follow",
  },
  "/about": {
    title: "About NeoPress — Independent Trilingual Journalism",
    description:
      "Learn how NeoPress brings Tunisia and world dispatches together in Arabic, French, and English with transparent source attribution.",
    robots: "index, follow",
  },
  "/contact": {
    title: "Contact NeoPress — Editorial Desk & Feedback",
    description:
      "Send feedback, source suggestions, or correction requests directly to the NeoPress editorial team.",
    robots: "index, follow",
  },
  "/privacy": {
    title: "Privacy Policy — NeoPress",
    description: "How NeoPress handles reader preferences, saved stories, and contact messages.",
    robots: "index, follow",
  },
  "/terms": {
    title: "Terms of Service — NeoPress",
    description: "Terms governing use of the NeoPress news reader and external publisher attribution.",
    robots: "index, follow",
  },
  "/login": {
    title: "Admin Sign In — NeoPress",
    description: "Sign in to the NeoPress editorial dashboard.",
    robots: "noindex, nofollow",
  },
  "/admin": {
    title: "Newsroom Admin — NeoPress",
    description: "NeoPress editorial newsroom administration dashboard.",
    robots: "noindex, nofollow",
  },
};

function upsertMeta(selector, attributes) {
  let el = document.head.querySelector(selector);
  if (!el) {
    el = document.createElement("meta");
    Object.entries(attributes).forEach(([k, v]) => {
      if (k !== "content") el.setAttribute(k, v);
    });
    document.head.appendChild(el);
  }
  el.setAttribute("content", attributes.content);
}

function upsertCanonical(href) {
  let el = document.head.querySelector('link[rel="canonical"]');
  if (!el) {
    el = document.createElement("link");
    el.setAttribute("rel", "canonical");
    document.head.appendChild(el);
  }
  el.setAttribute("href", href);
}

function RouteSeo() {
  const { pathname } = useLocation();

  useEffect(() => {
    const normalized = pathname === "/main" || pathname === "/website"
      ? "/"
      : pathname === "/dashboard"
        ? "/admin"
        : pathname;
    const meta = ROUTE_SEO[normalized] || ROUTE_SEO["/"];
    const canonicalUrl = `${window.location.origin}${normalized}`;

    document.title = meta.title;
    upsertMeta('meta[name="description"]', { name: "description", content: meta.description });
    upsertMeta('meta[property="og:title"]', { property: "og:title", content: meta.title });
    upsertMeta('meta[property="og:description"]', { property: "og:description", content: meta.description });
    upsertMeta('meta[property="og:url"]', { property: "og:url", content: canonicalUrl });
    upsertMeta('meta[name="twitter:title"]', { name: "twitter:title", content: meta.title });
    upsertMeta('meta[name="twitter:description"]', { name: "twitter:description", content: meta.description });
    upsertMeta('meta[name="robots"]', { name: "robots", content: meta.robots });
    upsertCanonical(canonicalUrl);
  }, [pathname]);

  return null;
}

const LoadingScreen = () => (
  <div className="min-h-screen flex items-center justify-center bg-paper dark:bg-ink-obsidian">
    <div
      className="h-8 w-8 rounded-full border-2 border-paper-line dark:border-ink-rule border-t-lapis dark:border-t-lapis-dark animate-spin"
      aria-label="Loading"
    />
  </div>
);

function ProtectedRoute({ loading, isAuthenticated, children }) {
  if (loading) {
    return <LoadingScreen />;
  }
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

function AppRoutes() {
  const navigate = useNavigate();
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const verifyToken = async () => {
      const token = localStorage.getItem("authToken");
      if (!token) {
        setIsAuthenticated(false);
        setCurrentUser(null);
        setLoading(false);
        return;
      }

      try {
        const user = await authService.me();
        setCurrentUser(user || null);
        setIsAuthenticated(true);
      } catch {
        try {
          localStorage.removeItem("authToken");
        } catch {}
        setCurrentUser(null);
        setIsAuthenticated(false);
      } finally {
        setLoading(false);
      }
    };

    verifyToken();
  }, []);

  const handleLoginSuccess = useCallback(
    (user) => {
      setCurrentUser(user || null);
      setIsAuthenticated(true);
      navigate("/admin", { replace: true });
    },
    [navigate]
  );

  const handleLogout = useCallback(() => {
    authService.logout();
    setCurrentUser(null);
    setIsAuthenticated(false);
    navigate("/login", { replace: true });
  }, [navigate]);

  return (
    <ErrorBoundary>
      <RouteSeo />
      <Suspense fallback={<LoadingScreen />}>
        <Routes>
          <Route
            path="/login"
            element={
              loading ? (
                <LoadingScreen />
              ) : isAuthenticated ? (
                <Navigate to="/admin" replace />
              ) : (
                <Login onLoginSuccess={handleLoginSuccess} />
              )
            }
          />

          <Route path="/" element={<MainView />} />
          <Route path="/main" element={<Navigate to="/" replace />} />
          <Route path="/website" element={<Navigate to="/" replace />} />
          <Route path="/about" element={<InfoPage page="about" />} />
          <Route path="/contact" element={<InfoPage page="contact" />} />
          <Route path="/privacy" element={<InfoPage page="privacy" />} />
          <Route path="/terms" element={<InfoPage page="terms" />} />

          <Route path="/dashboard" element={<Navigate to="/admin" replace />} />

          <Route
            path="/admin"
            element={
              <ProtectedRoute loading={loading} isAuthenticated={isAuthenticated}>
                <NeoPressDashboard currentUser={currentUser} onLogout={handleLogout} />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </ErrorBoundary>
  );
}

function App() {
  return (
    <Router>
      <AppRoutes />
    </Router>
  );
}

export default App;
