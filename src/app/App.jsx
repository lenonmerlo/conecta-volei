import { RefreshCw } from "lucide-react";
import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import escudoConecta from "../assets/conecta-logo.webp";
import BottomNav from "../components/BottomNav/BottomNav";
import RulesUpdateModal from "../components/RulesUpdateModal/RulesUpdateModal";
import { isAdmin } from "../domain/admins";
import "./App.css";
import { AuthProvider, useAuth } from "./AuthContext";

const Admin = lazy(() => import("../pages/Admin/Admin"));
const AthleteProfile = lazy(
  () => import("../pages/AthleteProfile/AthleteProfile"),
);
const Athletes = lazy(() => import("../pages/Athletes/Athletes"));
const GameDetail = lazy(() => import("../pages/GameDetail/GameDetail"));
const Home = lazy(() => import("../pages/Home/Home"));
const IconLab = lazy(() => import("../pages/IconLab/IconLab"));
const Login = lazy(() => import("../pages/Login/Login"));
const MatchScoring = lazy(() => import("../pages/MatchScoring/MatchScoring"));
const Profile = lazy(() => import("../pages/Profile/Profile"));
const Rules = lazy(() => import("../pages/Rules/Rules"));
const Teams = lazy(() => import("../pages/Teams/Teams"));
const Demo = lazy(() => import("../pages/Demo/Demo"));

function RoutesFallback() {
  return <div className="app__loading">Carregando pagina...</div>;
}

function AppShell() {
  const { pathname } = useLocation();
  const {
    user,
    checkingSession,
    sessionError,
    needsRulesAcceptance,
    retrySessionCheck,
    logout,
  } = useAuth();

  if (pathname === "/demo") {
    return <Suspense fallback={<RoutesFallback />}><Demo /></Suspense>;
  }

  if (pathname.startsWith("/score/")) {
    return (
      <Suspense fallback={<RoutesFallback />}>
        <Routes>
          <Route path="/score/:gameId" element={<MatchScoring />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    );
  }

  if (checkingSession) {
    return <RoutesFallback />;
  }

  if (sessionError) {
    return (
      <div className="app">
        <main className="app__main">
          <p className="app__loading">
            Não foi possível conferir sua sessão. Verifique a conexão.
          </p>
          <button type="button" onClick={retrySessionCheck}>
            Tentar novamente
          </button>
          <button type="button" onClick={logout}>
            Sair
          </button>
        </main>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="app-public">
        <Suspense fallback={<RoutesFallback />}>
          <Routes>
            <Route path="/" element={<Login />} />
            <Route path="/athletes" element={<Athletes />} />
            <Route path="/athlete/:id" element={<AthleteProfile />} />
            <Route path="/rules" element={<Rules />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </div>
    );
  }

  if (needsRulesAcceptance && user.acceptedRules && pathname !== "/") {
    return <Navigate to="/" replace />;
  }

  if (needsRulesAcceptance && !user.acceptedRules) {
    return (
      <div className="app">
        <main className="app__main">
          <Suspense fallback={<RoutesFallback />}>
            <Routes>
              <Route path="/rules" element={<Rules />} />
              <Route path="*" element={<Navigate to="/rules" replace />} />
            </Routes>
          </Suspense>
        </main>
      </div>
    );
  }

  return (
    <div className="app">
      <header className="app__header">
        <div className="app__brand">
          <img
            className="app__brand-image"
            src={escudoConecta}
            alt="Escudo Conecta Vôlei"
          />
          <div className="app__brand-text">
            <h1 className="app__logo">Conecta Vôlei</h1>
            <p className="app__subtitle">
              Agenda, presença e equilíbrio de times em clima de quadra.
            </p>
          </div>
          <button
            className="app__refresh-btn"
            type="button"
            onClick={() => window.location.reload()}
            title="Atualizar página"
            aria-label="Atualizar página"
          >
            <RefreshCw size={18} />
          </button>
        </div>
      </header>

      <main className="app__main">
        <Suspense fallback={<RoutesFallback />}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/athletes" element={<Athletes />} />
            <Route path="/athlete/:id" element={<AthleteProfile />} />
            <Route path="/rules" element={<Rules />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/game/:id" element={<GameDetail />} />
            <Route path="/teams" element={<Teams />} />
            <Route path="/voting/:gameId" element={<Navigate to="/" replace />} />
            <Route path="/awards" element={<Navigate to="/" replace />} />
            <Route path="/icon-lab" element={<IconLab />} />
            <Route
              path="/admin"
              element={isAdmin(user) ? <Admin /> : <Navigate to="/" replace />}
            />
          </Routes>
        </Suspense>
      </main>

      <BottomNav />
      {needsRulesAcceptance && <RulesUpdateModal key={user.id} />}
    </div>
  );
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AppShell />
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
