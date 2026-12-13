export default function RatingStars({ rating, className = '' }) {
  const value = Number(rating);
  const roundedRating = Number.isFinite(value)
    ? Math.max(0, Math.min(5, Math.round(value)))
    : 0;
  const accessibleRating = Number.isFinite(value) ? value.toFixed(1) : '0.0';

  return (
    <span
      role="img"
      aria-label={`${accessibleRating} out of 5 stars`}
      className={`inline-flex items-center gap-0.5 text-beeswax ${className}`}
    >
      {Array.from({ length: 5 }, (_, index) => (
        <span
          key={index}
          aria-hidden="true"
          className={index < roundedRating ? '' : 'text-dust/40'}
        >
          ★
        </span>
      ))}
    </span>
  );
}
