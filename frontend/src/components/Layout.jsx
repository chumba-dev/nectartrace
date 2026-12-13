import { Outlet, useLocation } from 'react-router-dom';
import Navbar from './Navbar';
import Footer from './Footer';
import { MarketplaceFooter, MarketplaceHeader } from './MarketplaceChrome';

export default function Layout() {
  const { pathname } = useLocation();
  const isAuthRoute =
    pathname === '/login' ||
    pathname === '/register' ||
    pathname.startsWith('/register/') ||
    pathname === '/verify-email';
  const isMarketplaceRoute =
    pathname === '/marketplace' || pathname.startsWith('/listings/');

  if (isAuthRoute) {
    return (
      <div className="min-h-svh bg-obsidian">
        <Outlet />
      </div>
    );
  }

  if (isMarketplaceRoute) {
    return (
      <div className="nt-marketplace-shell">
        <MarketplaceHeader />
        <main className="nt-mp-main">
          <Outlet />
        </main>
        <MarketplaceFooter />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-obsidian">
      <Navbar />
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}
