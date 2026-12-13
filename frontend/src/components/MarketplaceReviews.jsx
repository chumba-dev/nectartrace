import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { reviewsApi } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import Card from './ui/Card';
import Badge from './ui/Badge';
import Button from './ui/Button';
import RatingStars from './RatingStars';

const REVIEW_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
const EDIT_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const REPORT_REASONS = [
  ['FAKE', 'Fake or misleading'],
  ['SPAM', 'Spam'],
  ['ABUSIVE', 'Abusive or harmful'],
  ['OFF_TOPIC', 'Off topic'],
  ['OTHER', 'Other'],
];

function formatDate(value) {
  if (!value) return 'Date unavailable';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date unavailable';
  return date.toLocaleDateString('en-KE', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function ReviewRatingSelect({ id, label, value, onChange }) {
  return (
    <div>
      <label className="mb-1.5 block text-xs text-dust" htmlFor={id}>
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-md border border-dust/20 bg-obsidian px-3 py-2 text-sm text-ivory"
      >
        <option value="">Not rated</option>
        {[5, 4, 3, 2, 1].map((rating) => (
          <option key={rating} value={rating}>
            {rating}
          </option>
        ))}
      </select>
    </div>
  );
}

function ReviewForm({ order, review, now, pending, error, onSubmit }) {
  const [rating, setRating] = useState(review?.rating || 0);
  const [qualityRating, setQualityRating] = useState(
    review?.qualityRating?.toString() || ''
  );
  const [accuracyRating, setAccuracyRating] = useState(
    review?.accuracyRating?.toString() || ''
  );
  const [deliveryRating, setDeliveryRating] = useState(
    review?.deliveryRating?.toString() || ''
  );
  const [comment, setComment] = useState(review?.comment || '');
  const [photoUrl, setPhotoUrl] = useState(review?.photoUrl || '');
  const [formError, setFormError] = useState('');
  const editAge =
    review && now !== null ? now - new Date(review.createdAt).getTime() : 0;
  const editClosed = Boolean(
    review && now !== null && editAge > EDIT_WINDOW_MS
  );
  const isHidden = review?.status === 'HIDDEN';
  const inputClass =
    'w-full rounded-md border border-dust/20 bg-obsidian px-3 py-2 text-sm text-ivory placeholder:text-dust/50 focus:border-beeswax focus:outline-none';

  const submit = (event) => {
    event.preventDefault();
    setFormError('');
    if (!rating) {
      setFormError('Choose an overall rating first.');
      return;
    }

    onSubmit({
      orderId: order.id,
      reviewId: review?.id,
      rating,
      qualityRating: qualityRating ? Number(qualityRating) : null,
      accuracyRating: accuracyRating ? Number(accuracyRating) : null,
      deliveryRating: deliveryRating ? Number(deliveryRating) : null,
      comment,
      photoUrl,
    });
  };

  return (
    <Card className="p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-lg text-ivory">
          {review
            ? `Edit review for order #${order.id}`
            : `Review order #${order.id}`}
        </h3>
        {review?.status === 'FLAGGED' && (
          <Badge variant="pending">Under review</Badge>
        )}
      </div>

      {isHidden ? (
        <p className="text-sm text-dust">
          This review is hidden and cannot be edited.
        </p>
      ) : editClosed ? (
        <p className="text-sm text-dust">
          The 7-day edit period for this review has ended.
        </p>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <fieldset>
            <legend className="mb-1 text-sm text-dust">Overall rating</legend>
            <div
              className="flex gap-1"
              role="group"
              aria-label="Overall rating"
            >
              {[1, 2, 3, 4, 5].map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-label={`${value} star${value === 1 ? '' : 's'}`}
                  aria-pressed={rating === value}
                  onClick={() => setRating(value)}
                  className={`text-3xl leading-none transition-colors ${
                    value <= rating ? 'text-beeswax' : 'text-dust/40'
                  }`}
                >
                  ★
                </button>
              ))}
            </div>
          </fieldset>

          <div className="grid gap-3 sm:grid-cols-3">
            <ReviewRatingSelect
              id={`quality-${order.id}`}
              label="Honey quality"
              value={qualityRating}
              onChange={setQualityRating}
            />
            <ReviewRatingSelect
              id={`accuracy-${order.id}`}
              label="Matched description"
              value={accuracyRating}
              onChange={setAccuracyRating}
            />
            <ReviewRatingSelect
              id={`delivery-${order.id}`}
              label="Delivery"
              value={deliveryRating}
              onChange={setDeliveryRating}
            />
          </div>

          <div>
            <label
              className="mb-1.5 block text-sm text-dust"
              htmlFor={`review-comment-${order.id}`}
            >
              Your review (optional)
            </label>
            <textarea
              id={`review-comment-${order.id}`}
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              maxLength={500}
              rows={4}
              className={inputClass}
              placeholder="What did the honey taste like? Did it match the batch details?"
            />
            <p className="mt-1 text-right text-xs text-dust">
              {comment.length} / 500
            </p>
          </div>

          <div>
            <label
              className="mb-1.5 block text-sm text-dust"
              htmlFor={`review-photo-${order.id}`}
            >
              Photo URL (optional)
            </label>
            <input
              id={`review-photo-${order.id}`}
              type="url"
              value={photoUrl}
              onChange={(event) => setPhotoUrl(event.target.value)}
              maxLength={2048}
              className={inputClass}
              placeholder="https://..."
            />
          </div>

          {(formError || error) && (
            <p className="text-sm text-red-300" role="alert">
              {formError || error}
            </p>
          )}
          <Button type="submit" disabled={pending}>
            {pending ? 'Saving…' : review ? 'Save changes' : 'Post review'}
          </Button>
        </form>
      )}
    </Card>
  );
}

function AspectSummary({ aspects }) {
  const labels = [
    ['qualityRating', 'Honey quality'],
    ['accuracyRating', 'Matched description'],
    ['deliveryRating', 'Delivery'],
  ];

  return (
    <dl className="space-y-2">
      {labels.map(([key, label]) =>
        aspects?.[key] === null || aspects?.[key] === undefined ? null : (
          <div key={key} className="flex justify-between gap-4 text-sm">
            <dt className="text-dust">{label}</dt>
            <dd className="font-medium text-ivory">
              {Number(aspects[key]).toFixed(1)}
            </dd>
          </div>
        )
      )}
    </dl>
  );
}

export default function MarketplaceReviews({
  listingId,
  cooperativeId,
  orders = [],
  ordersLoading,
  ordersError,
  retryOrders,
}) {
  const { isAuthenticated, user } = useAuth();
  const queryClient = useQueryClient();
  const isBuyer = user?.role === 'BUYER';
  const [sort, setSort] = useState('newest');
  const [reportingId, setReportingId] = useState(null);
  const [reportReason, setReportReason] = useState('SPAM');
  const [reportNote, setReportNote] = useState('');
  const [replyingId, setReplyingId] = useState(null);
  const [replyBody, setReplyBody] = useState('');
  const [now, setNow] = useState(null);
  const inputClass =
    'w-full rounded-md border border-dust/20 bg-obsidian px-3 py-2 text-sm text-ivory placeholder:text-dust/50 focus:border-beeswax focus:outline-none';

  useEffect(() => {
    const timer = window.setTimeout(() => setNow(Date.now()), 0);
    return () => window.clearTimeout(timer);
  }, []);

  const reviewsQuery = useQuery({
    queryKey: ['listing-reviews', listingId],
    queryFn: () =>
      reviewsApi
        .listForListing(listingId)
        .then((response) => response.data.data),
  });
  const mineQuery = useQuery({
    queryKey: ['my-reviews'],
    queryFn: () => reviewsApi.mine().then((response) => response.data.data),
    enabled: isBuyer,
  });

  const reviewMutation = useMutation({
    mutationFn: ({ reviewId, ...data }) =>
      reviewId ? reviewsApi.update(reviewId, data) : reviewsApi.create(data),
    onSuccess: (_response, variables) => {
      queryClient.invalidateQueries({
        queryKey: ['listing-reviews', listingId],
      });
      queryClient.invalidateQueries({ queryKey: ['my-reviews'] });
      queryClient.invalidateQueries({ queryKey: ['listing', listingId] });
      queryClient.invalidateQueries({ queryKey: ['listings'] });
      toast.success(variables.reviewId ? 'Review updated' : 'Review posted');
    },
    onError: (error) => {
      toast.error(error.message || 'Unable to save review');
    },
  });

  const reportMutation = useMutation({
    mutationFn: ({ reviewId, reason, note }) =>
      reviewsApi.report(reviewId, { reason, note }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['listing-reviews', listingId],
      });
      setReportingId(null);
      setReportNote('');
      toast.success('Review reported for moderation');
    },
    onError: (error) => {
      toast.error(error.message || 'Unable to report review');
    },
  });

  const replyMutation = useMutation({
    mutationFn: ({ reviewId, body }) => reviewsApi.reply(reviewId, body),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['listing-reviews', listingId],
      });
      setReplyingId(null);
      setReplyBody('');
      toast.success('Cooperative reply posted');
    },
    onError: (error) => {
      toast.error(error.message || 'Unable to post reply');
    },
  });

  const ownReviews = useMemo(() => mineQuery.data || [], [mineQuery.data]);
  const ownReviewIds = useMemo(
    () => new Set(ownReviews.map((review) => review.id)),
    [ownReviews]
  );
  const reviews = useMemo(
    () => reviewsQuery.data?.reviews || [],
    [reviewsQuery.data]
  );
  const sortedReviews = useMemo(() => {
    const result = [...reviews];
    if (sort === 'highest') return result.sort((a, b) => b.rating - a.rating);
    if (sort === 'lowest') return result.sort((a, b) => a.rating - b.rating);
    return result.sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [reviews, sort]);
  const myListingReviews = useMemo(
    () =>
      ownReviews.filter(
        (review) => String(review.listingId) === String(listingId)
      ),
    [listingId, ownReviews]
  );
  const reviewByOrder = useMemo(
    () => new Map(myListingReviews.map((review) => [review.orderId, review])),
    [myListingReviews]
  );
  const completedOrders = useMemo(
    () =>
      (orders || []).filter(
        (order) =>
          String(order.listingId) === String(listingId) &&
          order.status === 'COMPLETED' &&
          order.completedAt
      ),
    [listingId, orders]
  );
  const eligibleOrders =
    now === null
      ? []
      : completedOrders.filter((order) => {
          const age = now - new Date(order.completedAt).getTime();
          return age >= 0 && age <= REVIEW_WINDOW_MS;
        });
  const canReply =
    user?.role === 'COOPERATIVE_STAFF' &&
    Number(user.cooperativeMembership?.cooperativeId ?? user.cooperativeId) ===
      Number(cooperativeId);
  const summary = reviewsQuery.data || {
    count: 0,
    average: null,
    distribution: {},
    aspects: {},
  };

  return (
    <div className="nt-mp-reviews space-y-6">
      {isBuyer && (
        <section aria-labelledby="write-review-heading" className="space-y-4">
          <div>
            <p className="mb-1 font-mono text-xs uppercase tracking-wider text-beeswax">
              Verified buyer reviews
            </p>
            <h2
              id="write-review-heading"
              className="font-display text-2xl text-ivory"
            >
              Share your experience
            </h2>
          </div>

          {ordersLoading && (
            <Card className="p-5 text-sm text-dust">
              Loading completed orders…
            </Card>
          )}
          {ordersError && (
            <Card className="border-red-500/30 bg-red-500/5 p-5">
              <p className="mb-4 text-sm text-red-300">
                Could not load your order eligibility. {ordersError.message}
              </p>
              <Button type="button" size="sm" onClick={retryOrders}>
                Retry
              </Button>
            </Card>
          )}
          {mineQuery.isLoading && (
            <Card className="p-5 text-sm text-dust">
              Checking your previous reviews…
            </Card>
          )}
          {mineQuery.error && (
            <Card className="border-red-500/30 bg-red-500/5 p-5">
              <p className="mb-4 text-sm text-red-300">
                Could not load your review history. {mineQuery.error.message}
              </p>
              <Button
                type="button"
                size="sm"
                onClick={() => mineQuery.refetch()}
                disabled={mineQuery.isFetching}
              >
                {mineQuery.isFetching ? 'Retrying…' : 'Retry'}
              </Button>
            </Card>
          )}
          {!ordersLoading &&
            !ordersError &&
            !mineQuery.isLoading &&
            !mineQuery.error &&
            now !== null &&
            eligibleOrders.length === 0 && (
              <Card className="p-5 text-sm text-dust">
                {completedOrders.length > 0
                  ? 'The 30-day review window for your completed orders has closed.'
                  : 'Reviews unlock after you confirm receipt of an order for this listing.'}
              </Card>
            )}
          {!mineQuery.isLoading &&
            !mineQuery.error &&
            eligibleOrders.map((order) => {
              const review = reviewByOrder.get(order.id);
              return (
                <ReviewForm
                  key={order.id}
                  order={order}
                  review={review}
                  now={now}
                  pending={
                    reviewMutation.isPending &&
                    reviewMutation.variables?.orderId === order.id
                  }
                  error={
                    reviewMutation.isError &&
                    reviewMutation.variables?.orderId === order.id
                      ? reviewMutation.error.message
                      : ''
                  }
                  onSubmit={(data) => reviewMutation.mutate(data)}
                />
              );
            })}
        </section>
      )}

      <section aria-labelledby="published-reviews-heading">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="mb-1 font-mono text-xs uppercase tracking-wider text-beeswax">
              Listing feedback
            </p>
            <h2
              id="published-reviews-heading"
              className="font-display text-2xl text-ivory"
            >
              Reviews ({summary.count})
            </h2>
          </div>
          <label className="text-sm text-dust">
            <span className="sr-only">Sort reviews</span>
            <select
              aria-label="Sort reviews"
              value={sort}
              onChange={(event) => setSort(event.target.value)}
              className="rounded-md border border-dust/20 bg-obsidian px-3 py-2 text-ivory"
            >
              <option value="newest">Newest</option>
              <option value="highest">Highest rated</option>
              <option value="lowest">Lowest rated</option>
            </select>
          </label>
        </div>

        {reviewsQuery.isLoading && (
          <Card className="p-5 text-sm text-dust">Loading reviews…</Card>
        )}
        {reviewsQuery.error && (
          <Card className="border-red-500/30 bg-red-500/5 p-5">
            <p className="mb-4 text-sm text-red-300">
              Could not load reviews. {reviewsQuery.error.message}
            </p>
            <Button
              type="button"
              size="sm"
              onClick={() => reviewsQuery.refetch()}
              disabled={reviewsQuery.isFetching}
            >
              {reviewsQuery.isFetching ? 'Retrying…' : 'Retry'}
            </Button>
          </Card>
        )}
        {!reviewsQuery.isLoading &&
          !reviewsQuery.error &&
          summary.count > 0 && (
            <Card className="mb-5 grid gap-5 p-5 md:grid-cols-[150px_1fr_1fr] md:items-center">
              <div>
                <p className="font-display text-4xl text-ivory">
                  {summary.average === null
                    ? 'New'
                    : Number(summary.average).toFixed(1)}
                </p>
                {summary.average !== null && (
                  <RatingStars
                    rating={summary.average}
                    className="mt-1 text-lg"
                  />
                )}
                <p className="mt-1 text-xs text-dust">
                  {summary.average === null
                    ? `${summary.count} review${summary.count === 1 ? '' : 's'}; rating appears after 3`
                    : `${summary.count} verified buyer reviews`}
                </p>
              </div>
              <div className="space-y-1.5">
                {[5, 4, 3, 2, 1].map((rating) => {
                  const count = Number(summary.distribution?.[rating] || 0);
                  const width =
                    summary.count > 0 ? (count / summary.count) * 100 : 0;
                  return (
                    <div
                      key={rating}
                      className="grid grid-cols-[28px_1fr_24px] items-center gap-2 text-xs text-dust"
                    >
                      <span>{rating}★</span>
                      <span className="h-2 overflow-hidden rounded-full bg-dust/15">
                        <span
                          className="block h-full rounded-full bg-beeswax"
                          style={{ width: `${width}%` }}
                        />
                      </span>
                      <span className="text-right">{count}</span>
                    </div>
                  );
                })}
              </div>
              <AspectSummary aspects={summary.aspects} />
            </Card>
          )}

        {!reviewsQuery.isLoading &&
          !reviewsQuery.error &&
          sortedReviews.length === 0 && (
            <Card className="p-5 text-sm text-dust">
              No published reviews yet.
            </Card>
          )}

        <div className="space-y-4">
          {sortedReviews.map((review) => {
            const canReport = isAuthenticated && !ownReviewIds.has(review.id);
            return (
              <Card key={review.id} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <RatingStars rating={review.rating} />
                      <Badge variant="verified">Verified purchase</Badge>
                    </div>
                    <p className="mt-2 text-sm text-dust">
                      <span className="font-medium text-ivory">
                        {review.reviewerName}
                      </span>{' '}
                      · {formatDate(review.createdAt)}
                      {review.editedAt ? ' · Edited' : ''}
                    </p>
                  </div>
                  {canReport && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        setReportingId(
                          reportingId === review.id ? null : review.id
                        )
                      }
                    >
                      Report
                    </Button>
                  )}
                </div>

                {review.comment && (
                  <p className="mt-4 whitespace-pre-line text-sm text-dust">
                    {review.comment}
                  </p>
                )}
                <p className="mt-3 text-xs text-dust">
                  {[
                    review.qualityRating && `Quality ${review.qualityRating}`,
                    review.accuracyRating &&
                      `Matched description ${review.accuracyRating}`,
                    review.deliveryRating &&
                      `Delivery ${review.deliveryRating}`,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                {review.photoUrl && (
                  <img
                    src={review.photoUrl}
                    alt="Photo attached to this buyer review"
                    loading="lazy"
                    className="mt-4 max-h-64 rounded-lg border border-dust/10 object-contain"
                  />
                )}

                {review.reply && (
                  <div className="mt-4 rounded-lg bg-beeswax/10 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-beeswax">
                      Reply from the cooperative
                    </p>
                    <p className="mt-2 whitespace-pre-line text-sm text-dust">
                      {review.reply.body}
                    </p>
                  </div>
                )}

                {canReply && !review.reply && (
                  <div className="mt-4">
                    {replyingId === review.id ? (
                      <form
                        onSubmit={(event) => {
                          event.preventDefault();
                          replyMutation.mutate({
                            reviewId: review.id,
                            body: replyBody,
                          });
                        }}
                        className="space-y-3"
                      >
                        <label
                          className="sr-only"
                          htmlFor={`reply-${review.id}`}
                        >
                          Reply to review
                        </label>
                        <textarea
                          id={`reply-${review.id}`}
                          value={replyBody}
                          onChange={(event) => setReplyBody(event.target.value)}
                          maxLength={2000}
                          rows={3}
                          className={inputClass}
                          placeholder="Write a response…"
                          required
                        />
                        <div className="flex gap-2">
                          <Button
                            type="submit"
                            size="sm"
                            disabled={replyMutation.isPending}
                          >
                            {replyMutation.isPending
                              ? 'Posting…'
                              : 'Post reply'}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => setReplyingId(null)}
                          >
                            Cancel
                          </Button>
                        </div>
                      </form>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setReplyingId(review.id)}
                      >
                        Reply as cooperative
                      </Button>
                    )}
                  </div>
                )}

                {reportingId === review.id && (
                  <form
                    onSubmit={(event) => {
                      event.preventDefault();
                      reportMutation.mutate({
                        reviewId: review.id,
                        reason: reportReason,
                        note: reportNote,
                      });
                    }}
                    className="mt-4 space-y-3 rounded-lg border border-dust/10 p-4"
                  >
                    <label
                      className="block text-sm text-dust"
                      htmlFor={`report-reason-${review.id}`}
                    >
                      Why are you reporting this review?
                    </label>
                    <select
                      id={`report-reason-${review.id}`}
                      value={reportReason}
                      onChange={(event) => setReportReason(event.target.value)}
                      className="w-full rounded-md border border-dust/20 bg-obsidian px-3 py-2 text-sm text-ivory"
                    >
                      {REPORT_REASONS.map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                    <label
                      className="sr-only"
                      htmlFor={`report-note-${review.id}`}
                    >
                      Additional details
                    </label>
                    <textarea
                      id={`report-note-${review.id}`}
                      value={reportNote}
                      onChange={(event) => setReportNote(event.target.value)}
                      maxLength={500}
                      rows={2}
                      className={inputClass}
                      placeholder="Additional details (optional)"
                    />
                    <div className="flex gap-2">
                      <Button
                        type="submit"
                        size="sm"
                        disabled={reportMutation.isPending}
                      >
                        {reportMutation.isPending ? 'Sending…' : 'Send report'}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setReportingId(null)}
                      >
                        Cancel
                      </Button>
                    </div>
                  </form>
                )}
              </Card>
            );
          })}
        </div>
      </section>
    </div>
  );
}
