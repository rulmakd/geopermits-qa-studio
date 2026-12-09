"use client";

import React from "react";

type ButtonVariant = "primary" | "secondary" | "outline" | "ghost" | "subtle-blue" | "danger";
type ButtonSize = "xs" | "sm" | "md";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  children: React.ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white border border-blue-600 shadow-xs",
  secondary:
    "bg-slate-900 hover:bg-slate-800 text-white border border-slate-900 shadow-xs",
  outline:
    "bg-white hover:bg-slate-50 active:bg-slate-100 text-slate-700 border border-slate-200 hover:border-slate-300 shadow-2xs",
  ghost:
    "bg-transparent hover:bg-slate-100 text-slate-600 hover:text-slate-900 border border-transparent",
  "subtle-blue":
    "bg-blue-50 hover:bg-blue-100/80 text-blue-700 border border-blue-200/80",
  danger:
    "bg-rose-600 hover:bg-rose-700 text-white border border-rose-600 shadow-xs",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  xs: "px-2 py-1 text-[11px] rounded-md gap-1.5 leading-none h-7",
  sm: "px-2.5 py-1.5 text-xs rounded-lg gap-1.5 leading-none h-8",
  md: "px-3.5 py-2 text-xs rounded-lg gap-2 leading-none h-9",
};

export function Button({
  variant = "outline",
  size = "sm",
  className = "",
  type = "button",
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center font-medium transition-all duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

type BadgeTone = "neutral" | "blue" | "emerald" | "amber" | "rose" | "indigo";

const BADGE_CLASSES: Record<BadgeTone, string> = {
  neutral: "bg-slate-100 text-slate-700 border-slate-200/70",
  blue: "bg-blue-50 text-blue-700 border-blue-200/80",
  emerald: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
  amber: "bg-amber-50 text-amber-800 border-amber-200/80",
  rose: "bg-rose-50 text-rose-700 border-rose-200/80",
  indigo: "bg-indigo-50 text-indigo-700 border-indigo-200/80",
};

export function Badge({
  tone = "neutral",
  className = "",
  children,
}: {
  tone?: BadgeTone;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-medium leading-tight ${BADGE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function Card({
  className = "",
  children,
  ...rest
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`bg-white border border-slate-200/90 rounded-xl shadow-xs ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
}

export function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
  size = "sm",
}: {
  value: T;
  onChange: (val: T) => void;
  options: { value: T; label: React.ReactNode }[];
  size?: "xs" | "sm";
}) {
  return (
    <div className="inline-flex items-center rounded-lg bg-slate-100/90 p-0.5 border border-slate-200/80">
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={`inline-flex items-center gap-1.5 rounded-md font-medium transition-all duration-150 cursor-pointer ${
              size === "xs" ? "px-2.5 py-1 text-[11px]" : "px-3 py-1 text-xs"
            } ${
              active
                ? "bg-white text-slate-900 shadow-xs ring-1 ring-slate-200/60"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
