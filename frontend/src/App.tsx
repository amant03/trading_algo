import { Suspense, useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import Topbar from './components/Topbar';
import Ticker from './components/Ticker';
import StatusBanner from './components/StatusBanner';
import Footer from './components/Footer';
import RequireAuth from './components/RequireAuth';
import Seo from './components/Seo';
import { Toasts } from './components/Toasts';
import AskChat from './components/AskChat';
import RouteScroll from './components/RouteScroll';
import AppErrorBoundary from './components/AppErrorBoundary';
import { lazyRoute } from './lib/lazyRoute';
import { ensureRouteData } from './ws';
import Home from './pages/Home';
import './learn.css';
import './insights.css';
import './pages/home.css';
import './ui.css';

// Route-level code splitting: only the shell + landing page load up front.
const DashInsights = lazyRoute(() => import('./pages/Dashboard'));
const Screener = lazyRoute(() => import('./pages/Screener'));
const Sectors = lazyRoute(() => import('./pages/Sectors'));
const SectorDetail = lazyRoute(() => import('./pages/SectorDetail'));
const RatioTest = lazyRoute(() => import('./pages/RatioTest'));
const Stock = lazyRoute(() => import('./pages/Stock'));
const Funds = lazyRoute(() => import('./pages/Funds'));
const AssetDetail = lazyRoute(() => import('./pages/Asset'));
const Trading = lazyRoute(() => import('./pages/Trading'));
const Algorithms = lazyRoute(() => import('./pages/Algorithms'));
const Watchlist = lazyRoute(() => import('./pages/Watchlist'));
const Paper = lazyRoute(() => import('./pages/Paper'));
const TechnicalCharts = lazyRoute(() => import('./pages/TechnicalCharts'));
const DataHealthPage = lazyRoute(() => import('./pages/DataHealth'));
const Compare = lazyRoute(() => import('./pages/Compare'));
const Test = lazyRoute(() => import('./pages/Test'));
const Login = lazyRoute(() => import('./pages/Login'));
const Signup = lazyRoute(() => import('./pages/Signup'));
const Profile = lazyRoute(() => import('./pages/Profile'));
const KiteCli = lazyRoute(() => import('./pages/KiteCli'));
const About = lazyRoute(() => import('./pages/About'));
const VibeTrading = lazyRoute(() => import('./pages/VibeTrading'));
const US = lazyRoute(() => import('./pages/US'));
const NotFound = lazyRoute(() => import('./pages/NotFound'));
const LearnHome = lazyRoute(() => import('./pages/LearnHome'));
const LearnGlossaryPage = lazyRoute(() => import('./pages/LearnGlossary'));
const LearnModulePage = lazyRoute(() => import('./pages/LearnModule'));
const LearnChapterPage = lazyRoute(() => import('./pages/LearnChapter'));

function RouteFallback() {
  return (
    <div className="empty" style={{ padding: '48px 16px', textAlign: 'center', fontFamily: 'var(--font-mono)' }}>
      loading…
    </div>
  );
}

export default function App() {
  const pathname = useLocation().pathname;
  const path = pathname;
  const learning = path.startsWith('/learn');
  const stock = path.startsWith('/stock/');
  const globalAsset = path.startsWith('/asset/');
  const home = path === '/';
  const insights = path === '/insights';

  // Load heavy artifacts only for the screen that needs them: the landing
  // page and single-stock tabs never download the full 13+ MB analysis book.
  useEffect(() => {
    ensureRouteData(pathname);
  }, [pathname]);
  // Insights uses the full width; its sections live in a compact in-page rail.
  return (
    <div className="app">
      <a className="skip-link" href="#main">Skip to content</a>
      <Seo />
      <RouteScroll />
      <Topbar />
      <StatusBanner />
      <Ticker />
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
          <AppErrorBoundary key={pathname}>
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
              <Route path="/kite-cli" element={<KiteCli />} />
              <Route path="/about" element={<About />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
            </Suspense>
          </AppErrorBoundary>
        </main>
      </div>
      <Footer />
      <Toasts />
      <AskChat />
    </div>
  );
}
