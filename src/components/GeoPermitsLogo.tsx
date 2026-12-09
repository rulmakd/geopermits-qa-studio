import React from "react";

export function GeoPermitsLogo({ className = "w-8 h-8" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={className}
      aria-label="GeoPermits Logo"
      role="img"
    >
      <defs>
        <linearGradient id="gpGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#1e3a8a" />
          <stop offset="100%" stopColor="#2563eb" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="16" fill="url(#gpGrad)" />
      <rect
        x="17"
        y="17"
        width="26"
        height="26"
        rx="4"
        fill="none"
        stroke="#ffffff"
        strokeOpacity="0.9"
        strokeWidth="3.2"
      />
      <path
        d="M23 31 L29.5 37.5 L47 16"
        fill="none"
        stroke="#ffffff"
        strokeWidth="4.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
