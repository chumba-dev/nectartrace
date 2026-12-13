import { useState } from 'react';

export default function MarketplaceImage({
  src,
  alt,
  className = '',
  loading = 'lazy',
}) {
  const [failedSource, setFailedSource] = useState(null);

  if (!src || failedSource === src) {
    return (
      <div
        className={`flex items-center justify-center overflow-hidden rounded-lg bg-white ${className}`}
        role="img"
        aria-label={`${alt} unavailable; showing a honey jar illustration`}
      >
        <svg
          viewBox="0 0 200 220"
          className="h-full max-h-64 w-auto max-w-full"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="marketplace-honey" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#E8A020" />
              <stop offset="1" stopColor="#A96800" />
            </linearGradient>
          </defs>
          <ellipse
            cx="100"
            cy="202"
            rx="63"
            ry="8"
            fill="#0D0D0D"
            opacity=".22"
          />
          <rect x="68" y="20" width="64" height="25" rx="6" fill="#4A3010" />
          <path
            d="M58 44h84v17c12 7 20 20 20 35v74c0 18-14 32-32 32H74c-18 0-32-14-32-32V96c0-15 8-28 20-35V44Z"
            fill="url(#marketplace-honey)"
          />
          <path
            d="M60 86c0 39 3 67 8 94"
            fill="none"
            stroke="#FFF"
            strokeLinecap="round"
            strokeOpacity=".38"
            strokeWidth="7"
          />
          <rect
            x="66"
            y="98"
            width="68"
            height="59"
            rx="6"
            fill="#F5F0E8"
            opacity=".94"
          />
          <text
            x="100"
            y="123"
            fill="#4A3010"
            fontFamily="sans-serif"
            fontSize="10"
            fontWeight="700"
            textAnchor="middle"
          >
            NECTAR
          </text>
          <text
            x="100"
            y="139"
            fill="#4A3010"
            fontFamily="sans-serif"
            fontSize="10"
            fontWeight="700"
            textAnchor="middle"
          >
            TRACE
          </text>
        </svg>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={loading}
      onError={() => setFailedSource(src)}
      className={className}
    />
  );
}
