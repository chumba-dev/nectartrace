import { useMemo, useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { listingsApi, ordersApi } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import MonoText from '../components/ui/MonoText';
import Skeleton from '../components/ui/Skeleton';
import MarketplaceImage from '../components/MarketplaceImage';
import RatingStars from '../components/RatingStars';
import MarketplaceReviews from '../components/MarketplaceReviews';
import {
  clearPendingOrder,
  getPendingOrder,
  savePendingOrder,
} from '../lib/pendingOrder';

const MARKETPLACE_REVIEWS_ENABLED = true;
const ORDER_STEPS = ['Placed', 'Confirmed', 'Delivered', 'Completed'];
const ORDER_ISSUE_TYPES = [
  ['NOT_AS_DESCRIBED', 'Not as described'],
  ['NOT_DELIVERED', 'Not delivered'],
  ['DAMAGED', 'Damaged'],
  ['BATCH_MISMATCH', 'Batch mismatch'],
  ['OTHER', 'Other'],
];

function formatNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number.toLocaleString('en-KE') : '—';
}

function formatDate(
  value,
  options = { month: 'long', day: 'numeric', year: 'numeric' }
) {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Not recorded';
  return date.toLocaleDateString('en-KE', options);
}

function Fact({ label, value }) {
  return (
    <div className="border-b border-dust/10 pb-2">
      <dt className="text-xs uppercase tracking-wide text-dust">{label}</dt>
      <dd className="mt-1 break-words text-sm text-ivory">{value}</dd>
    </div>
  );
}

function OrderTracker({
  order,
  onConfirmReceipt,
  isConfirming,
  onReportIssue,
  isReportingIssue,
}) {
  const [issueFormOpen, setIssueFormOpen] = useState(false);
  const [issueType, setIssueType] = useState('NOT_AS_DESCRIBED');
  const [issueDescription, setIssueDescription] = useState('');
  const [issueError, setIssueError] = useState('');
  const cancelled = order.status === 'CANCELLED';
  const activeStep =
    order.status === 'COMPLETED'
      ? 3
      : order.status === 'DELIVERED'
        ? 2
        : order.status === 'CONFIRMED'
          ? 1
          : 0;
  const {
    data: issues,
    isLoading: issuesLoading,
    error: issuesError,
    isFetching: issuesFetching,
    refetch: refetchIssues,
  } = useQuery({
    queryKey: ['order-issues', order.id],
    queryFn: () =>
      ordersApi.listIssues(order.id).then((response) => response.data.data),
  });

  const submitIssue = async (event) => {
    event.preventDefault();
    setIssueError('');
    try {
      await onReportIssue(order.id, {
        type: issueType,
        description: issueDescription,
      });
      setIssueFormOpen(false);
      setIssueDescription('');
    } catch (error) {
      setIssueError(error.message || 'Unable to submit the order issue');
    }
  };

  return (
    <Card
      className={`nt-mp-trk p-5 ${
        cancelled ? 'border-red-500/30 bg-red-500/[0.04]' : ''
      }`}
    >
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-xs uppercase tracking-wider text-dust">
            Order #{order.id}
          </p>
          <p className="mt-1 text-sm text-ivory">
            {order.fulfilment === 'DELIVERY' ? 'Delivery' : 'Pickup'} ·{' '}
            {formatNumber(order.quantityKg)} kg · KES{' '}
            {formatNumber(order.totalPrice)}
          </p>
        </div>
        <Badge
          variant={
            order.status === 'PENDING'
              ? 'pending'
              : cancelled
                ? 'sold'
                : 'verified'
          }
        >
          {order.status}
        </Badge>
      </div>

      {cancelled ? (
        <div className="rounded-md border border-red-500/20 bg-red-500/5 px-4 py-3">
          <p className="font-medium text-red-300">Order cancelled</p>
          <p className="mt-1 text-sm text-dust">
            This order will not proceed. Contact the cooperative if you need
            more information.
          </p>
        </div>
      ) : (
        <ol
          aria-label={`Order progress: ${order.status.toLowerCase()}`}
          className="nt-mp-steps"
        >
          {ORDER_STEPS.map((step, index) => {
            const complete = index < activeStep || order.status === 'COMPLETED';
            const current =
              index === activeStep && order.status !== 'COMPLETED';

            return (
              <li
                key={step}
                aria-current={current ? 'step' : undefined}
                className={`nt-mp-step${complete ? ' done' : current ? ' current' : ''}`}
              >
                {step}
              </li>
            );
          })}
        </ol>
      )}

      {order.status === 'DELIVERED' && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-dust/10 pt-4">
          <p className="text-sm text-dust">
            Confirm receipt after the honey has arrived.
          </p>
          <Button
            type="button"
            size="sm"
            onClick={() => onConfirmReceipt(order.id)}
            disabled={isConfirming}
          >
            {isConfirming ? 'Confirming…' : 'Confirm receipt'}
          </Button>
        </div>
      )}
      {order.status === 'COMPLETED' && order.completedAt && (
        <p className="mt-4 text-xs text-dust">
          Receipt confirmed{' '}
          {formatDate(order.completedAt, {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          })}
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-dust/10 pt-4">
        <p className="text-xs text-dust">
          Placed{' '}
          {formatDate(order.createdAt, {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          })}
        </p>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => setIssueFormOpen((open) => !open)}
        >
          {issueFormOpen ? 'Close issue report' : 'Report a problem'}
        </Button>
      </div>

      {issueFormOpen && (
        <form onSubmit={submitIssue} className="mt-4 space-y-3">
          <label
            className="block text-sm text-dust"
            htmlFor={`issue-type-${order.id}`}
          >
            Problem type
          </label>
          <select
            id={`issue-type-${order.id}`}
            value={issueType}
            onChange={(event) => setIssueType(event.target.value)}
            className="w-full rounded-md border border-dust/20 bg-obsidian px-3 py-2 text-sm text-ivory"
          >
            {ORDER_ISSUE_TYPES.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <label className="sr-only" htmlFor={`issue-description-${order.id}`}>
            Describe the order problem
          </label>
          <textarea
            id={`issue-description-${order.id}`}
            value={issueDescription}
            onChange={(event) => setIssueDescription(event.target.value)}
            maxLength={2000}
            rows={3}
            required
            className="w-full rounded-md border border-dust/20 bg-obsidian px-3 py-2 text-sm text-ivory placeholder:text-dust/50 focus:border-beeswax focus:outline-none"
            placeholder="Describe the issue. This report is private."
          />
          {issueError && (
            <p className="text-sm text-red-300" role="alert">
              {issueError}
            </p>
          )}
          <Button type="submit" size="sm" disabled={isReportingIssue}>
            {isReportingIssue ? 'Sending…' : 'Send private report'}
          </Button>
        </form>
      )}

      <div className="mt-4 space-y-2">
        {issuesLoading && (
          <p className="text-xs text-dust">Loading private issue reports…</p>
        )}
        {issuesError && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-red-300">
            <span>Could not load private issue reports.</span>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => refetchIssues()}
              disabled={issuesFetching}
            >
              {issuesFetching ? 'Retrying…' : 'Retry'}
            </Button>
          </div>
        )}
        {(issues || []).map((issue) => (
          <div
            key={issue.id}
            className="rounded-md border border-dust/10 bg-obsidian/50 px-3 py-2 text-xs"
          >
            <p className="font-medium text-ivory">
              {issue.type.replaceAll('_', ' ')} · {issue.status}
            </p>
            <p className="mt-1 whitespace-pre-line text-dust">
              {issue.description}
            </p>
            {issue.resolution && (
              <p className="mt-1 text-sage">Resolution: {issue.resolution}</p>
            )}
          </div>
        ))}
      </div>
    </Card>
  );
}

export default function ListingDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { isAuthenticated, user } = useAuth();
  const queryClient = useQueryClient();
  const canOrder = user?.role === 'BUYER';
  const [initialPendingOrder] = useState(() => getPendingOrder(id));
  const [quantity, setQuantity] = useState(() =>
    initialPendingOrder ? String(initialPendingOrder.quantityKg) : '5'
  );
  const [fulfilment, setFulfilment] = useState(
    initialPendingOrder?.fulfilment || 'PICKUP'
  );
  const [notes, setNotes] = useState(initialPendingOrder?.notes || '');
  const [orderError, setOrderError] = useState('');
  const [restoredOrder, setRestoredOrder] = useState(
    Boolean(initialPendingOrder)
  );
  const [activeInfoTab, setActiveInfoTab] = useState(
    MARKETPLACE_REVIEWS_ENABLED ? 'reviews' : 'traceability'
  );

  useEffect(() => {
    document.title = 'Listing — NectarTrace';
  }, []);

  const {
    data: listing,
    isLoading,
    error,
    refetch: refetchListing,
    isFetching: isListingFetching,
  } = useQuery({
    queryKey: ['listing', id],
    queryFn: () => listingsApi.get(id).then((res) => res.data.data),
    enabled: Boolean(id),
  });

  const {
    data: orders,
    isLoading: isOrdersLoading,
    error: ordersError,
    refetch: refetchOrders,
    isFetching: isOrdersFetching,
  } = useQuery({
    queryKey: ['orders'],
    queryFn: () => ordersApi.list().then((res) => res.data.data),
    enabled: canOrder,
  });

  const listingOrders = useMemo(
    () =>
      canOrder
        ? (orders || [])
            .filter((order) => String(order.listingId) === String(id))
            .sort(
              (a, b) =>
                new Date(b.createdAt).getTime() -
                new Date(a.createdAt).getTime()
            )
        : [],
    [canOrder, id, orders]
  );

  const orderMutation = useMutation({
    mutationFn: (data) => ordersApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['listings'] });
      queryClient.invalidateQueries({ queryKey: ['listing', id] });
      clearPendingOrder(id);
      setRestoredOrder(false);
      setQuantity('5');
      setFulfilment('PICKUP');
      setNotes('');
      setOrderError('');
      toast.success('Order placed');
    },
    onError: (mutationError) => {
      const message = mutationError.message || 'Failed to place order';
      setOrderError(message);
      toast.error(message);
    },
  });

  const receiptMutation = useMutation({
    mutationFn: (orderId) => ordersApi.confirmReceipt(orderId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      toast.success('Receipt confirmed. Order completed.');
    },
    onError: (mutationError) => {
      toast.error(mutationError.message || 'Unable to confirm receipt');
    },
  });

  const issueMutation = useMutation({
    mutationFn: ({ orderId, data }) => ordersApi.createIssue(orderId, data),
    onSuccess: (_response, variables) => {
      queryClient.invalidateQueries({
        queryKey: ['order-issues', variables.orderId],
      });
      toast.success('Private order issue reported');
    },
    onError: (mutationError) => {
      toast.error(mutationError.message || 'Unable to report the order issue');
    },
  });

  const handleOrder = (event) => {
    event.preventDefault();
    setOrderError('');

    const requestedQuantity = Number(quantity);
    const availableQuantity = Number(listing.quantityKg);
    if (
      !Number.isFinite(requestedQuantity) ||
      requestedQuantity < 1 ||
      requestedQuantity > availableQuantity
    ) {
      setOrderError(
        `Enter a quantity greater than 0 and no more than ${formatNumber(
          availableQuantity
        )} kg.`
      );
      return;
    }

    if (!isAuthenticated) {
      const saved = savePendingOrder({
        listingId: id,
        quantityKg: requestedQuantity,
        fulfilment,
        notes,
      });
      if (!saved) {
        setOrderError(
          'We could not save your order details. Please try again before signing in.'
        );
        return;
      }

      navigate('/login', {
        state: {
          from: { pathname: `/listings/${id}` },
          authNotice:
            'Sign in or create a buyer account to continue your order.',
        },
      });
      return;
    }

    if (!canOrder) {
      setOrderError('Only buyer accounts can place marketplace orders.');
      return;
    }

    orderMutation.mutate({
      listingId: listing.id,
      quantityKg: requestedQuantity,
      fulfilment,
      notes,
    });
  };

  if (isLoading) {
    return (
      <div className="nt-mp-wrap nt-mp-detail">
        <Card className="max-w-3xl space-y-4 p-8">
          <Skeleton variant="title" className="w-1/3" />
          <Skeleton className="w-full" />
          <Skeleton className="w-5/6" />
          <Skeleton className="h-56 w-full" />
        </Card>
      </div>
    );
  }

  if (error || !listing) {
    return (
      <div className="nt-mp-wrap nt-mp-detail">
        <Card className="max-w-2xl p-6">
          <h1 className="mb-2 font-display text-2xl text-ivory">
            Could not load this listing
          </h1>
          <p className="mb-5 text-sm text-dust">
            {error?.message || 'This listing may no longer be available.'}
          </p>
          <div className="flex flex-wrap gap-3">
            <Button
              type="button"
              onClick={() => refetchListing()}
              disabled={isListingFetching}
            >
              {isListingFetching ? 'Retrying…' : 'Retry'}
            </Button>
            <Button to="/marketplace" variant="outline">
              Back to marketplace
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  const availableQuantity = Number(listing.quantityKg);
  const hasStock =
    listing.isAvailable !== false &&
    Number.isFinite(availableQuantity) &&
    availableQuantity > 0;
  const moisture = listing.batch?.moistureContent;
  const totalPrice = Number(quantity)
    ? Number(quantity) * Number(listing.pricePerKg)
    : 0;
  const inputClass =
    'w-full rounded-md border border-dust/20 bg-obsidian px-4 py-3 text-ivory placeholder:text-dust/50 transition-colors focus:border-beeswax focus:outline-none';
  const location =
    listing.cooperative?.ward ||
    listing.batch?.village ||
    listing.cooperative?.village ||
    listing.cooperative?.county ||
    'Baringo County';
  const listingTitle =
    listing.title?.trim() ||
    listing.description
      ?.trim()
      .split(/[.!?\n]/, 1)[0]
      .slice(0, 80) ||
    `${listing.cooperative?.name || 'Baringo'} Honey`;
  const description = listing.title ? listing.description : null;
  const ratingCount = Number(listing.ratingCount) || 0;
  const ratingAverage =
    ratingCount >= 3 ? Number(listing.ratingSum) / ratingCount : null;

  return (
    <div className="nt-mp-wrap nt-mp-detail">
      <Link to="/marketplace" className="nt-mp-back">
        <span aria-hidden="true">←</span> All honey
      </Link>

      <div className="nt-mp-dgrid">
        <div>
          <div className="nt-mp-dart">
            <MarketplaceImage
              src={listing.imageUrl}
              alt={`${listing.cooperative?.name || 'Baringo cooperative'} honey`}
              loading="eager"
              className="nt-mp-detail-image"
            />
          </div>
        </div>

        <div className="nt-mp-details">
          <section>
            <p className="nt-mp-location">{location}</p>
            <h1>{listingTitle}</h1>
            <div className="nt-mp-coop">
              {listing.cooperative?.name || 'Cooperative details unavailable'}
              {listing.cooperative?.isVerified && (
                <span className="nt-mp-verified">✓ Verified cooperative</span>
              )}
            </div>
            {description && <p className="nt-mp-description">{description}</p>}
            <div className="nt-mp-rating">
              {ratingAverage === null ? (
                <>
                  <span className="nt-mp-new">New</span>
                  <span>No public rating yet</span>
                </>
              ) : (
                <>
                  <RatingStars rating={ratingAverage} />
                  <b>{ratingAverage.toFixed(1)}</b>
                  <span>
                    ({ratingCount} {ratingCount === 1 ? 'review' : 'reviews'})
                  </span>
                </>
              )}
            </div>
            <p className="nt-mp-price">
              KES {formatNumber(listing.pricePerKg)}
              <small> per kg</small>
            </p>
            <dl className="nt-mp-facts">
              <Fact label="Location" value={location} />
              <Fact
                label="Harvested"
                value={formatDate(listing.batch?.harvestDate, {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                })}
              />
              <Fact
                label="Moisture"
                value={
                  moisture === null || moisture === undefined
                    ? 'Not recorded'
                    : `${formatNumber(moisture)}%`
                }
              />
              <Fact
                label="Available"
                value={
                  hasStock
                    ? `${formatNumber(availableQuantity)} kg`
                    : 'No stock'
                }
              />
            </dl>
          </section>

          {isAuthenticated && !canOrder ? (
            <Card className="nt-mp-buy">
              Marketplace orders can only be placed from a buyer account.
            </Card>
          ) : !hasStock ? (
            <Card className="nt-mp-buy">
              <h2 className="mb-1 font-display text-xl text-ivory">Sold out</h2>
              <p className="text-sm text-dust">
                The cooperative has no stock left from this batch.
              </p>
            </Card>
          ) : (
            <Card className="nt-mp-buy">
              <h2 className="mb-4 font-display text-xl text-ivory">
                Place an order
              </h2>
              {restoredOrder && (
                <div className="mb-4 rounded-md border border-beeswax/30 bg-beeswax/10 px-4 py-3 text-sm text-beeswax">
                  Your order details were restored. Review them before placing
                  the order.
                </div>
              )}
              {orderError && (
                <div
                  className="mb-4 rounded-md border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300"
                  role="alert"
                >
                  {orderError}
                </div>
              )}

              <form onSubmit={handleOrder} className="space-y-4">
                <div>
                  <label
                    className="mb-2 block text-sm text-dust"
                    htmlFor="listing-quantity"
                  >
                    Quantity (kg)
                  </label>
                  <input
                    id="listing-quantity"
                    type="number"
                    value={quantity}
                    onChange={(event) => setQuantity(event.target.value)}
                    step="1"
                    min="1"
                    max={availableQuantity}
                    className={inputClass}
                    required
                  />
                  <p className="mt-1.5 text-xs text-dust">
                    {formatNumber(availableQuantity)} kg available
                  </p>
                </div>

                <fieldset>
                  <legend className="mb-2 block text-sm text-dust">
                    Collection
                  </legend>
                  <div className="nt-mp-fulfilment">
                    {[
                      ['PICKUP', 'Pickup'],
                      ['DELIVERY', 'Delivery'],
                    ].map(([value, label]) => (
                      <label key={value}>
                        <input
                          type="radio"
                          name="fulfilment"
                          value={value}
                          checked={fulfilment === value}
                          onChange={() => setFulfilment(value)}
                        />
                        {label}
                      </label>
                    ))}
                  </div>
                </fieldset>

                <div className="flex items-baseline justify-between border-t border-dust/10 pt-4">
                  <span className="text-sm text-dust">Total</span>
                  <span className="font-display text-2xl text-ivory">
                    KES {formatNumber(totalPrice)}
                  </span>
                </div>

                <Button
                  type="submit"
                  size="lg"
                  className="w-full"
                  disabled={orderMutation.isPending}
                >
                  {orderMutation.isPending ? 'Placing order…' : 'Place order'}
                </Button>
                {!isAuthenticated && (
                  <p className="text-center text-xs text-dust">
                    You’ll be asked to sign in as a buyer.
                  </p>
                )}
                <p className="text-center text-xs text-dust">
                  The cooperative will coordinate payment and fulfilment after
                  confirming your order.
                </p>
              </form>
            </Card>
          )}
        </div>
      </div>

      {canOrder &&
        (isOrdersLoading || ordersError || listingOrders.length > 0) && (
          <section className="nt-mp-order-section">
            <div className="nt-mp-order-heading">
              <h2>
                {listingOrders.length === 1 ? 'Your order' : 'Your orders'}
              </h2>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => refetchOrders()}
                disabled={isOrdersFetching}
              >
                {isOrdersFetching ? 'Refreshing…' : 'Refresh status'}
              </Button>
            </div>

            {isOrdersLoading && (
              <Card className="p-5 text-sm text-dust">
                Loading your order status…
              </Card>
            )}

            {ordersError && (
              <Card className="border-red-500/30 bg-red-500/5 p-5">
                <p className="mb-4 text-sm text-red-300">
                  Could not load your order status. {ordersError.message}
                </p>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => refetchOrders()}
                  disabled={isOrdersFetching}
                >
                  {isOrdersFetching ? 'Retrying…' : 'Retry'}
                </Button>
              </Card>
            )}

            {!ordersError && listingOrders.length > 0 && (
              <div className="grid gap-4 md:grid-cols-2">
                {listingOrders.map((order) => (
                  <OrderTracker
                    key={order.id}
                    order={order}
                    onConfirmReceipt={(orderId) =>
                      receiptMutation.mutate(orderId)
                    }
                    isConfirming={
                      receiptMutation.isPending &&
                      receiptMutation.variables === order.id
                    }
                    onReportIssue={(orderId, data) =>
                      issueMutation.mutateAsync({ orderId, data })
                    }
                    isReportingIssue={
                      issueMutation.isPending &&
                      issueMutation.variables?.orderId === order.id
                    }
                  />
                ))}
              </div>
            )}
          </section>
        )}

      <section>
        <div
          className="nt-mp-tabs"
          role="tablist"
          aria-label="Listing information"
        >
          {[
            ...(MARKETPLACE_REVIEWS_ENABLED ? [['reviews', 'Reviews']] : []),
            ['traceability', 'Traceability'],
            ['cooperative', 'Cooperative'],
          ].map(([tab, label]) => (
            <button
              key={tab}
              id={`listing-tab-${tab}`}
              type="button"
              role="tab"
              aria-selected={activeInfoTab === tab}
              aria-controls="listing-tab-panel"
              onClick={() => setActiveInfoTab(tab)}
              className={`nt-mp-tab${activeInfoTab === tab ? ' active' : ''}`}
            >
              {tab === 'reviews' ? `Reviews (${ratingCount})` : label}
            </button>
          ))}
        </div>

        <div
          id="listing-tab-panel"
          role="tabpanel"
          aria-labelledby={`listing-tab-${activeInfoTab}`}
        >
          {activeInfoTab === 'traceability' ? (
            <Card className="nt-mp-panel p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-xl text-ivory">
                  Batch record
                </h2>
                <MonoText className="text-xs">
                  {listing.batch?.batchId || 'Batch ID unavailable'}
                </MonoText>
              </div>
              <dl className="grid grid-cols-2 gap-x-5 gap-y-4 md:grid-cols-4">
                <Fact label="Location" value={location} />
                <Fact
                  label="Harvested"
                  value={formatDate(listing.batch?.harvestDate)}
                />
                <Fact
                  label="Moisture"
                  value={
                    moisture === null || moisture === undefined
                      ? 'Not recorded'
                      : `${formatNumber(moisture)}%`
                  }
                />
                <Fact
                  label="Available"
                  value={
                    hasStock
                      ? `${formatNumber(availableQuantity)} kg`
                      : 'No stock'
                  }
                />
              </dl>
              <div className="mt-5 border-t border-dust/10 pt-4">
                <p className="mb-2 text-xs uppercase tracking-wide text-dust">
                  Polygon Amoy transaction
                </p>
                {listing.batch?.blockchainTxHash ? (
                  <a
                    href={`https://amoy.polygonscan.com/tx/${listing.batch.blockchainTxHash}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="break-all text-sm text-beeswax hover:underline"
                  >
                    View transaction on Polygonscan
                  </a>
                ) : (
                  <p className="text-sm text-dust">
                    No on-chain transaction is available for this batch.
                  </p>
                )}
              </div>
            </Card>
          ) : activeInfoTab === 'cooperative' ? (
            <Card className="nt-mp-panel p-6">
              <div className="mb-4 flex flex-wrap items-center gap-3">
                <h2 className="font-display text-xl text-ivory">
                  {listing.cooperative?.name ||
                    'Cooperative details unavailable'}
                </h2>
                {listing.cooperative?.isVerified ? (
                  <Badge variant="verified">Verified cooperative</Badge>
                ) : (
                  <Badge variant="pending">Verification not confirmed</Badge>
                )}
              </div>
              <dl className="grid grid-cols-2 gap-x-5 gap-y-4 md:grid-cols-3">
                <Fact
                  label="Village"
                  value={
                    listing.cooperative?.village ||
                    listing.batch?.village ||
                    'Not recorded'
                  }
                />
                <Fact
                  label="Ward"
                  value={listing.cooperative?.ward || 'Not recorded'}
                />
                <Fact
                  label="County"
                  value={listing.cooperative?.county || 'Not recorded'}
                />
                {listing.cooperative?.registrationNumber && (
                  <Fact
                    label="Registration"
                    value={listing.cooperative.registrationNumber}
                  />
                )}
              </dl>
              <p className="mt-5 border-t border-dust/10 pt-4 text-sm text-dust">
                This listing is associated with the cooperative that recorded
                the batch.
              </p>
              <p className="mt-4 text-sm text-dust">
                Cooperative rating:{' '}
                {Number(listing.cooperative?.ratingCount || 0) >= 3
                  ? `${(
                      Number(listing.cooperative.ratingSum) /
                      Number(listing.cooperative.ratingCount)
                    ).toFixed(
                      1
                    )} from ${listing.cooperative.ratingCount} reviews`
                  : 'New'}
              </p>
            </Card>
          ) : (
            <MarketplaceReviews
              listingId={listing.id}
              cooperativeId={listing.cooperative?.id}
              orders={orders || []}
              ordersLoading={isOrdersLoading}
              ordersError={ordersError}
              retryOrders={() => refetchOrders()}
            />
          )}
        </div>
      </section>
    </div>
  );
}
