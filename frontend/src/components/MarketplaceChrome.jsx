import { Link } from 'react-router-dom';
import './marketplace.css';

export function MarketplaceHeader() {
  return (
    <header className="nt-mp-header">
      <div className="nt-mp-wrap nt-mp-header-inner">
        <Link
          to="/"
          className="font-display text-xl font-bold tracking-tight text-ivory"
        >
          Nectar<span className="text-beeswax">Trace</span>
        </Link>
        <span className="nt-mp-pill">Marketplace</span>
      </div>
    </header>
  );
}

export function MarketplaceFooter() {
  return (
    <footer className="nt-mp-footer">
      <div className="nt-mp-wrap">
        Live listings from cooperatives. Batch records are linked where
        available. Reviews are opinions from verified buyers.
      </div>
    </footer>
  );
}
