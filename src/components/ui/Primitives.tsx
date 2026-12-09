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
    "bg-blue-600 hover:bg-blue-700 active:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 dark:active:bg-blue-700 text-white border border-blue-600 dark:border-blue-500 shadow-xs",
  secondary:
    "bg-slate-100 hover:bg-slate-200/80 active:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 dark:active:bg-zinc-600 text-slate-900 dark:text-zinc-100 border border-slate-200/90 dark:border-zinc-700 shadow-2xs",
  outline:
    "bg-white hover:bg-slate-50 active:bg-slate-100 dark:bg-zinc-900/90 dark:hover:bg-zinc-800 dark:active:bg-zinc-700 text-slate-700 dark:text-zinc-200 border border-slate-200 hover:border-slate-300 dark:border-zinc-800 dark:hover:border-zinc-700 shadow-2xs",
  ghost:
    "bg-transparent hover:bg-slate-100 dark:hover:bg-zinc-800/80 text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100 border border-transparent",
  "subtle-blue":
    "bg-blue-50 hover:bg-blue-100/80 dark:bg-blue-500/15 dark:hover:bg-blue-500/25 text-blue-700 dark:text-blue-300 border border-blue-200/80 dark:border-blue-500/30",
  danger:
    "bg-rose-600 hover:bg-rose-700 dark:bg-rose-600 dark:hover:bg-rose-500 text-white border border-rose-600 dark:border-rose-500 shadow-xs",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  xs: "px-3 py-1.5 text-[14px] rounded-lg gap-1.5 leading-none h-8",
  sm: "px-3.5 py-2 text-[14px] rounded-lg gap-2 leading-none h-9",
  md: "px-4 py-2.5 text-[15px] rounded-lg gap-2 leading-none h-10",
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
  neutral:
    "bg-slate-100 text-slate-700 border-slate-200/80 dark:bg-zinc-800/90 dark:text-zinc-300 dark:border-zinc-700",
  blue:
    "bg-blue-50 text-blue-700 border-blue-200/80 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30",
  emerald:
    "bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30",
  amber:
    "bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30",
  rose:
    "bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30",
  indigo:
    "bg-indigo-50 text-indigo-700 border-indigo-200/80 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30",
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
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[12px] font-medium leading-tight ${BADGE_CLASSES[tone]} ${className}`}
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
      className={`bg-white dark:bg-[#111114] border border-slate-200/90 dark:border-zinc-800 rounded-xl shadow-xs transition-colors duration-200 ${className}`}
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
    <div className="inline-flex items-center rounded-lg bg-slate-100/90 dark:bg-zinc-900 p-1 border border-slate-200/80 dark:border-zinc-800">
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={`inline-flex items-center gap-1.5 rounded-md font-medium transition-all duration-150 cursor-pointer whitespace-nowrap ${
              size === "xs" ? "px-2.5 py-1 text-[13px]" : "px-3 py-1.5 text-[14px]"
            } ${
              active
                ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-xs ring-1 ring-slate-200/60 dark:ring-zinc-700"
                : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100"
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export const INPUT_FIELD_CLASS =
  "border border-slate-200 dark:border-zinc-800 hover:border-slate-300 dark:hover:border-zinc-700 focus:border-blue-500 dark:focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 dark:focus:ring-blue-500/20 bg-white dark:bg-[#0f0f12] text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 outline-none transition-all";

export const SELECT_FIELD_CLASS =
  "border border-slate-200 dark:border-zinc-800 hover:border-slate-300 dark:hover:border-zinc-700 focus:border-blue-500 dark:focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 dark:focus:ring-blue-500/20 bg-white dark:bg-[#0f0f12] text-slate-800 dark:text-zinc-100 dark:[color-scheme:dark] outline-none cursor-pointer transition-all";
