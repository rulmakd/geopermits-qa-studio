import React from "react";

export function GeoPermitsLogo({ className = "w-10 h-10" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={className}
      aria-label="GeoPermits Logo"
      role="img"
    >
      <circle cx="32" cy="32" r="30" fill="#071521" />
      <rect
        x="17"
        y="17"
        width="26"
        height="26"
        rx="3"
        fill="none"
        stroke="#ffffff"
        strokeWidth="3.5"
      />
      <path
        d="M23 31 L29.5 37.5 L47 16"
        fill="none"
        stroke="#ffffff"
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
