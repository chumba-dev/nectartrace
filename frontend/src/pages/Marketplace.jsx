import { useMemo, useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { listingsApi } from '../lib/api';
import Card from '../components/ui/Card';
import Badge from '../components/ui/Badge';
import MonoText from '../components/ui/MonoText';
import Skeleton from '../components/ui/Skeleton';
import EmptyState from '../components/ui/EmptyState';
import Button from '../components/ui/Button';
import MarketplaceImage from '../components/MarketplaceImage';
import RatingStars from '../components/RatingStars';

const MARKETPLACE_REVIEWS_ENABLED = true;

function getLocation(listing) {
  return listing.batch?.village || listing.cooperative?.village || '';
}

function getHarvestTimestamp(listing) {
  const timestamp = new Date(listing.batch?.harvestDate).getTime();
  return Number.isNaN(timestamp) ? null : timestamp;
}

function formatHarvestDate(
  value,
  options = { month: 'short', year: 'numeric' }
) {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Not recorded';
  return date.toLocaleDateString('en-KE', options);
}

function formatNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number.toLocaleString('en-KE') : '—';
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
    queryFn: () => listingsApi.list().then((res) => res.data.data),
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
      if (sort === 'price-desc') {
        return Number(b.pricePerKg) - Number(a.pricePerKg);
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
    <div className="container-content py-14 md:py-20">
      <section className="mb-8 max-w-3xl md:mb-10">
        <p className="mb-3 font-mono text-sm uppercase tracking-widest text-beeswax">
          Marketplace
        </p>
        <h1 className="mb-4 text-display-md font-display text-ivory text-balance md:text-display-lg">
          Honey from Baringo, traced to the batch
        </h1>
        <p className="max-w-2xl text-lg text-dust text-pretty">
          Browse live listings from local cooperatives. Each listing links to
          its batch details and available on-chain record.
        </p>
      </section>

      <section
        aria-label="Filter marketplace listings"
        className="mb-6 flex flex-wrap items-center gap-3 rounded-lg border border-dust/10 bg-stone/60 p-4"
      >
        <label className="sr-only" htmlFor="marketplace-location">
          Location
        </label>
        <select
          id="marketplace-location"
          value={location}
          onChange={(event) => setLocation(event.target.value)}
          className="min-w-40 rounded-md border border-dust/20 bg-obsidian px-3 py-2 text-sm text-ivory"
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
          className="min-w-40 rounded-md border border-dust/20 bg-obsidian px-3 py-2 text-sm text-ivory"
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
          className="min-w-40 rounded-md border border-dust/20 bg-obsidian px-3 py-2 text-sm text-ivory"
        >
          <option value="newest">Newest harvest</option>
          <option value="price-asc">Lowest price</option>
          <option value="price-desc">Highest price</option>
        </select>

        <label className="flex items-center gap-2 text-sm text-dust">
          <input
            type="checkbox"
            checked={inStockOnly}
            onChange={(event) => setInStockOnly(event.target.checked)}
            className="accent-beeswax"
          />
          In stock only
        </label>

        {listings && (
          <p className="ml-auto text-sm text-dust" aria-live="polite">
            {visibleListings.length}{' '}
            {visibleListings.length === 1 ? 'listing' : 'listings'}
          </p>
        )}
      </section>

      {isLoading && (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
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
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {visibleListings.map((listing) => {
            const title =
              listing.cooperative?.name ||
              `Honey batch ${listing.batch?.batchId || ''}`.trim();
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
                className="block h-full rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-beeswax focus-visible:outline-offset-4"
              >
                <Card
                  hover
                  className="flex h-full flex-col border-dust/15 bg-stone"
                >
                  <div className="relative">
                    <MarketplaceImage
                      src={listing.imageUrl}
                      alt={`${title} honey`}
                      className="aspect-[4/3] w-full bg-beeswax/10 p-4 object-contain sm:p-6"
                    />
                    {!available && (
                      <Badge
                        variant="sold"
                        className="absolute left-3 top-3 bg-obsidian/90"
                      >
                        Sold out
                      </Badge>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col p-5">
                    <p className="mb-1 text-xs uppercase tracking-wide text-dust">
                      {listingLocation
                        ? `${listingLocation}, Baringo`
                        : listing.cooperative?.county || 'Baringo County'}
                    </p>
                    <h2 className="mb-2 font-display text-xl text-ivory">
                      {title}
                    </h2>
                    {listing.description && (
                      <p className="mb-3 line-clamp-2 text-sm text-dust">
                        {listing.description}
                      </p>
                    )}
                    <div className="mb-4 flex flex-wrap items-center gap-2">
                      <MonoText className="text-xs">
                        {listing.batch?.batchId || 'Batch ID unavailable'}
                      </MonoText>
                    </div>

                    {MARKETPLACE_REVIEWS_ENABLED &&
                      (averageRating === null ? (
                        <p className="mb-3 text-sm text-dust">
                          <span className="rounded-full bg-beeswax/15 px-2 py-0.5 text-xs font-semibold text-beeswax">
                            New
                          </span>
                          <span className="ml-2">No public rating yet</span>
                        </p>
                      ) : (
                        <div className="mb-3 flex items-center gap-2 text-sm text-dust">
                          <RatingStars rating={averageRating} />
                          <span>{averageRating.toFixed(1)}</span>
                          <span>
                            ({ratingCount}{' '}
                            {ratingCount === 1 ? 'review' : 'reviews'})
                          </span>
                        </div>
                      ))}

                    <div className="mt-auto flex items-end justify-between gap-3 border-t border-dust/10 pt-4">
                      <div>
                        <p className="font-display text-xl text-beeswax">
                          KES {formatNumber(listing.pricePerKg)}
                        </p>
                        <p className="font-mono text-xs text-dust">per kg</p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm text-ivory">
                          {available
                            ? `${formatNumber(quantity)} kg`
                            : 'No stock'}
                        </p>
                        <p className="text-xs text-dust">
                          {moisture === null || moisture === undefined
                            ? 'Moisture not recorded'
                            : `${formatNumber(moisture)}% moisture`}
                        </p>
                      </div>
                    </div>
                    <p className="mt-3 text-xs text-dust">
                      Harvested {formatHarvestDate(listing.batch?.harvestDate)}
                    </p>
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
