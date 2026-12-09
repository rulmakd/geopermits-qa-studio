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
          <stop offset="0%" stopColor="#1d4ed8" />
          <stop offset="100%" stopColor="#3b82f6" />
        </linearGradient>
      </defs>
      <rect
        x="2"
        y="2"
        width="60"
        height="60"
        rx="16"
        fill="url(#gpGrad)"
      />
      <rect
        x="16"
        y="17"
        width="26"
        height="28"
        rx="5"
        fill="none"
        stroke="#ffffff"
        strokeOpacity="0.92"
        strokeWidth="3.2"
      />
      <path
        d="M22.5 31.5 L29 38 L47.5 16.5"
        fill="none"
        stroke="#ffffff"
        strokeWidth="4.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
