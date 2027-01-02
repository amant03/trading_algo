import { Suspense, lazy, useEffect, useState } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import Topbar from './components/Topbar';
import Sidebar from './components/Sidebar';
import Ticker from './components/Ticker';
import StatusBanner from './components/StatusBanner';
import Footer from './components/Footer';
import RequireAuth from './components/RequireAuth';
import Seo from './components/Seo';
import { Toasts } from './components/Toasts';
import AskChat from './components/AskChat';
import RouteScroll from './components/RouteScroll';
import { ensureRouteData } from './ws';
import Home from './pages/Home';

// Route-level code splitting: only the shell + landing page load up front.
const DashInsights = lazy(() => import('./pages/Dashboard'));
const Screener = lazy(() => import('./pages/Screener'));
const Sectors = lazy(() => import('./pages/Sectors'));
const SectorDetail = lazy(() => import('./pages/SectorDetail'));
const RatioTest = lazy(() => import('./pages/RatioTest'));
const Stock = lazy(() => import('./pages/Stock'));
const Funds = lazy(() => import('./pages/Funds'));
const AssetDetail = lazy(() => import('./pages/Asset'));
const Trading = lazy(() => import('./pages/Trading'));
const Algorithms = lazy(() => import('./pages/Algorithms'));
const Watchlist = lazy(() => import('./pages/Watchlist'));
const Portfolio = lazy(() => import('./pages/Portfolio'));
const Paper = lazy(() => import('./pages/Paper'));
const TechnicalCharts = lazy(() => import('./pages/TechnicalCharts'));
const DataHealthPage = lazy(() => import('./pages/DataHealth'));
const Compare = lazy(() => import('./pages/Compare'));
const Test = lazy(() => import('./pages/Test'));
const Login = lazy(() => import('./pages/Login'));
const Signup = lazy(() => import('./pages/Signup'));
const Profile = lazy(() => import('./pages/Profile'));
const VerifyBreakouts = lazy(() => import('./pages/VerifyBreakouts'));
const KiteCli = lazy(() => import('./pages/KiteCli'));
const About = lazy(() => import('./pages/About'));
const VibeTrading = lazy(() => import('./pages/VibeTrading'));
const US = lazy(() => import('./pages/US'));
const NotFound = lazy(() => import('./pages/NotFound'));
const LearnHome = lazy(() => import('./pages/LearnHome'));
const LearnGlossaryPage = lazy(() => import('./pages/LearnGlossary'));
const LearnModulePage = lazy(() => import('./pages/LearnModule'));
const LearnChapterPage = lazy(() => import('./pages/LearnChapter'));

function RouteFallback() {
  return (
    <div className="route-loading" role="status" aria-live="polite">
      <span>Loading page</span>
      <div className="route-loading-lines" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
    </div>
  );
}

const SIDEBAR_PREF_KEY = 'tradealgo.sidebar.open';

function readSidebarPreference(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_PREF_KEY) !== '0';
  } catch {
    return true;
  }
}

export default function App() {
  const pathname = useLocation().pathname;
  const path = pathname;
  const learning = path.startsWith('/learn');
  const stock = path.startsWith('/stock/');
  const globalAsset = path.startsWith('/asset/');
  const home = path === '/';
  const insights = path === '/insights';
  const detailRoute = stock || globalAsset;

  // Stock / asset pages open with the left navigation closed so the chart and
  // model checks get the full width. Manual preferences are remembered for the
  // rest of the workspace and restored when leaving a stock page.
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return detailRoute ? false : readSidebarPreference();
  });

  useEffect(() => {
    if (detailRoute) setSidebarOpen(false);
    else setSidebarOpen(readSidebarPreference());
  }, [pathname, detailRoute]);

  const toggleSidebar = () => {
    setSidebarOpen((open) => {
      const next = !open;
      if (!detailRoute) {
        try {
          window.localStorage.setItem(SIDEBAR_PREF_KEY, next ? '1' : '0');
        } catch {
          // storage unavailable (private mode) — keep in-memory state
        }
      }
      return next;
    });
  };

  // Load heavy artifacts only for the screen that needs them: the landing
  // page and single-stock tabs never download the full 13+ MB analysis book.
  useEffect(() => {
    ensureRouteData(pathname);
  }, [pathname]);
  // Insights uses the full width; its sections live in a compact in-page rail.
  return (
    <div className={`app${sidebarOpen ? '' : ' sidebar-collapsed'}`}>
      <a className="skip-link" href="#main">Skip to content</a>
      <Seo />
      <RouteScroll />
      <Sidebar open={sidebarOpen} onToggle={toggleSidebar} />
      <div className="app-body">
        <Topbar sidebarOpen={sidebarOpen} onToggleSidebar={toggleSidebar} />
        <StatusBanner />
        {!home && <Ticker />}
        <div
          className={
            home
              ? 'main main-no-sidebar home-main'
              : insights
                ? 'main main-no-sidebar insights-main'
                : learning
                  ? 'main main-no-sidebar learn-main'
                  : stock
                    ? 'main main-stock'
                    : globalAsset
                      ? 'main main-stock'
                      : 'main main-no-sidebar'
          }
        >
          <main className="content" id="main">
            <Suspense fallback={<RouteFallback />}>
              <Routes>
                <Route path="/" element={<Home />} />
              <Route path="/insights" element={<DashInsights />} />
              <Route path="/screener" element={<Screener />} />
              <Route path="/sectors" element={<Sectors />} />
              <Route path="/sector/:slug" element={<SectorDetail />} />
              <Route path="/ratio-test" element={<RatioTest />} />
              <Route path="/learn" element={<LearnHome />} />
              <Route path="/learn/glossary" element={<LearnGlossaryPage />} />
              <Route path="/learn/:moduleSlug" element={<LearnModulePage />} />
              <Route path="/learn/:moduleSlug/:chapterSlug" element={<LearnChapterPage />} />
              <Route path="/stock/:symbol" element={<Stock />} />
              <Route path="/funds" element={<Funds />} />
              <Route path="/asset/:symbol" element={<AssetDetail />} />
              <Route path="/trading" element={<RequireAuth><Trading /></RequireAuth>} />
              <Route path="/algorithms" element={<RequireAuth><Algorithms /></RequireAuth>} />
              <Route path="/watchlist" element={<Watchlist />} />
              <Route path="/portfolio" element={<Portfolio />} />
              <Route path="/test" element={<Test />} />
              <Route path="/paper" element={<Paper />} />
              <Route path="/technical-charts" element={<TechnicalCharts />} />
              <Route path="/data-health" element={<DataHealthPage />} />
              <Route path="/compare" element={<Compare />} />
              <Route path="/vibe" element={<VibeTrading />} />
              <Route path="/us" element={<US />} />
              <Route path="/login" element={<Login />} />
              <Route path="/signup" element={<Signup />} />
              <Route path="/profile" element={<Profile />} />
              <Route path="/profile/verify-breakouts" element={<VerifyBreakouts />} />
              <Route path="/kite-cli" element={<KiteCli />} />
              <Route path="/about" element={<About />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
            </Suspense>
          </main>
        </div>
        <Footer />
      </div>
      <Toasts />
      <AskChat />
    </div>
  );
}
