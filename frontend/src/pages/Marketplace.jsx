import { useMemo, useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { listingsApi } from '../lib/api';
import Card from '../components/ui/Card';
import Skeleton from '../components/ui/Skeleton';
import EmptyState from '../components/ui/EmptyState';
import Button from '../components/ui/Button';
import MarketplaceImage from '../components/MarketplaceImage';
import RatingStars from '../components/RatingStars';

const MARKETPLACE_REVIEWS_ENABLED = true;

function getLocation(listing) {
  return (
    listing.cooperative?.ward ||
    listing.batch?.village ||
    listing.cooperative?.village ||
    ''
  );
}

function getHarvestTimestamp(listing) {
  const timestamp = new Date(listing.batch?.harvestDate).getTime();
  return Number.isNaN(timestamp) ? null : timestamp;
}

function formatNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number.toLocaleString('en-KE') : '—';
}

function getListingTitle(listing) {
  const title = listing.title?.trim();
  if (title) return title;
  const description = listing.description?.trim();
  if (description) return description.split(/[.!?\n]/, 1)[0].slice(0, 80);
  return `${listing.cooperative?.name || 'Baringo'} Honey`;
}

export default function Marketplace() {
  const [location, setLocation] = useState('');
  const [moistureLimit, setMoistureLimit] = useState('');
  const [sort, setSort] = useState('newest');
  const [inStockOnly, setInStockOnly] = useState(false);

  useEffect(() => {
    document.title = 'Marketplace — NectarTrace';
  }, []);

  const {
    data: listings,
    isLoading,
    isFetching,
    error,
    refetch,
  } = useQuery({
    queryKey: ['listings'],
    queryFn: () =>
      listingsApi.list({ includeSoldOut: true }).then((res) => res.data.data),
  });

  const locations = useMemo(
    () =>
      [...new Set((listings || []).map(getLocation).filter(Boolean))].sort(
        (a, b) => a.localeCompare(b)
      ),
    [listings]
  );

  const visibleListings = useMemo(() => {
    const filtered = (listings || []).filter((listing) => {
      const listingLocation = getLocation(listing);
      const moisture = Number(listing.batch?.moistureContent);
      const hasMoisture =
        listing.batch?.moistureContent !== null &&
        listing.batch?.moistureContent !== undefined &&
        Number.isFinite(moisture);
      const available =
        listing.isAvailable !== false && Number(listing.quantityKg) > 0;

      if (location && listingLocation !== location) return false;
      if (moistureLimit && (!hasMoisture || moisture > Number(moistureLimit))) {
        return false;
      }
      if (inStockOnly && !available) return false;
      return true;
    });

    return filtered.sort((a, b) => {
      if (sort === 'price-asc') {
        return Number(a.pricePerKg) - Number(b.pricePerKg);
      }
      if (sort === 'rated') {
        const aCount = Number(a.ratingCount) || 0;
        const bCount = Number(b.ratingCount) || 0;
        const aRating = aCount >= 3 ? Number(a.ratingSum) / aCount : -1;
        const bRating = bCount >= 3 ? Number(b.ratingSum) / bCount : -1;
        if (aRating !== bRating) return bRating - aRating;
      }

      const aHarvest = getHarvestTimestamp(a);
      const bHarvest = getHarvestTimestamp(b);
      if (aHarvest === null) return bHarvest === null ? 0 : 1;
      if (bHarvest === null) return -1;
      return bHarvest - aHarvest;
    });
  }, [inStockOnly, listings, location, moistureLimit, sort]);

  const resetFilters = () => {
    setLocation('');
    setMoistureLimit('');
    setSort('newest');
    setInStockOnly(false);
  };

  return (
    <div className="nt-mp-wrap nt-mp-browser">
      <section className="nt-mp-hero">
        <h1>Honey from Baringo, traced to the batch</h1>
        <p>
          Every listing comes from a cooperative with a batch record. Ratings
          come only from buyers who completed an order.
        </p>
      </section>

      <section
        aria-label="Filter marketplace listings"
        className="nt-mp-filters"
      >
        <label className="sr-only" htmlFor="marketplace-location">
          Location
        </label>
        <select
          id="marketplace-location"
          value={location}
          onChange={(event) => setLocation(event.target.value)}
          className="nt-mp-select"
        >
          <option value="">All locations</option>
          {locations.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>

        <label className="sr-only" htmlFor="marketplace-moisture">
          Maximum moisture
        </label>
        <select
          id="marketplace-moisture"
          value={moistureLimit}
          onChange={(event) => setMoistureLimit(event.target.value)}
          className="nt-mp-select"
        >
          <option value="">Any moisture</option>
          <option value="18">Up to 18%</option>
          <option value="19">Up to 19%</option>
          <option value="20">Up to 20%</option>
        </select>

        <label className="sr-only" htmlFor="marketplace-sort">
          Sort listings
        </label>
        <select
          id="marketplace-sort"
          value={sort}
          onChange={(event) => setSort(event.target.value)}
          className="nt-mp-select"
        >
          <option value="newest">Newest harvest</option>
          <option value="price-asc">Lowest price</option>
          <option value="rated">Highest rated</option>
        </select>

        <label className="nt-mp-check">
          <input
            type="checkbox"
            checked={inStockOnly}
            onChange={(event) => setInStockOnly(event.target.checked)}
            className="accent-beeswax"
          />
          In stock only
        </label>

        {listings && (
          <p className="nt-mp-count" aria-live="polite">
            {visibleListings.length}{' '}
            {visibleListings.length === 1 ? 'listing' : 'listings'}
          </p>
        )}
      </section>

      {isLoading && (
        <div className="nt-mp-grid nt-mp-skeletons">
          {[1, 2, 3].map((item) => (
            <Card key={item}>
              <Skeleton className="aspect-[4/3] w-full rounded-none" />
              <div className="space-y-4 p-6">
                <Skeleton variant="title" className="w-2/3" />
                <Skeleton className="w-full" />
                <Skeleton className="w-5/6" />
                <Skeleton variant="title" className="w-1/3" />
              </div>
            </Card>
          ))}
        </div>
      )}

      {error && (
        <Card className="border-red-500/30 bg-red-500/5 p-6">
          <p className="mb-4 text-red-300">
            Could not load marketplace listings. {error.message}
          </p>
          <Button type="button" onClick={() => refetch()} disabled={isFetching}>
            {isFetching ? 'Retrying…' : 'Retry'}
          </Button>
        </Card>
      )}

      {listings && listings.length === 0 && !error && (
        <Card className="p-6">
          <EmptyState
            title="No listings yet"
            description="There are no available honey listings right now. Please check back soon."
            action={<Button to="/">Back to home</Button>}
          />
        </Card>
      )}

      {listings && listings.length > 0 && visibleListings.length === 0 && (
        <Card className="p-6 text-center">
          <h2 className="mb-2 font-display text-xl text-ivory">
            No listings match these filters
          </h2>
          <p className="mb-5 text-sm text-dust">
            Try a different location or moisture limit.
          </p>
          <Button type="button" variant="outline" onClick={resetFilters}>
            Clear filters
          </Button>
        </Card>
      )}

      {visibleListings.length > 0 && (
        <div className="nt-mp-grid">
          {visibleListings.map((listing) => {
            const title = getListingTitle(listing);
            const listingLocation = getLocation(listing);
            const quantity = Number(listing.quantityKg);
            const available =
              listing.isAvailable !== false &&
              Number.isFinite(quantity) &&
              quantity > 0;
            const moisture = listing.batch?.moistureContent;
            const ratingCount = Number(listing.ratingCount) || 0;
            const averageRating =
              ratingCount >= 3 ? Number(listing.ratingSum) / ratingCount : null;

            return (
              <Link
                key={listing.id}
                to={`/listings/${listing.id}`}
                className="nt-mp-card"
              >
                <div className="nt-mp-art">
                  <MarketplaceImage
                    src={listing.imageUrl}
                    alt={`${title} honey`}
                    className="nt-mp-art-image"
                  />
                  {!available && <span className="nt-mp-tag">Sold out</span>}
                </div>

                <div className="nt-mp-card-body">
                  <p className="nt-mp-location">
                    {listingLocation
                      ? `${listingLocation}, ${listing.cooperative?.county || 'Baringo'}`
                      : listing.cooperative?.county || 'Baringo County'}
                  </p>
                  <h2>{title}</h2>
                  <div className="nt-mp-coop">
                    {listing.cooperative?.name ||
                      'Cooperative details unavailable'}
                    {listing.cooperative?.isVerified && (
                      <span className="nt-mp-verified">✓ Verified</span>
                    )}
                  </div>

                  {MARKETPLACE_REVIEWS_ENABLED &&
                    (averageRating === null ? (
                      <p className="nt-mp-rating">
                        <span className="nt-mp-new">New</span>
                        <span className="ml-2">No public rating yet</span>
                      </p>
                    ) : (
                      <div className="nt-mp-rating">
                        <RatingStars rating={averageRating} />
                        <span>{averageRating.toFixed(1)}</span>
                        <span>
                          ({ratingCount}{' '}
                          {ratingCount === 1 ? 'review' : 'reviews'})
                        </span>
                      </div>
                    ))}

                  <div className="nt-mp-meta">
                    <div>
                      <b>
                        KES {formatNumber(listing.pricePerKg)}
                        <small> /kg</small>
                      </b>
                    </div>
                    <span className="nt-mp-mono">
                      {moisture === null || moisture === undefined
                        ? 'Moisture not recorded'
                        : `${formatNumber(moisture)}% moisture`}
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
