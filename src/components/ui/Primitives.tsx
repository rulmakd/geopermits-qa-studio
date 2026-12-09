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
    "bg-blue-600 hover:bg-blue-700 active:bg-blue-800 dark:bg-white dark:hover:bg-neutral-200 dark:active:bg-neutral-300 text-white dark:text-black border border-blue-600 dark:border-white shadow-xs",
  secondary:
    "bg-slate-900 hover:bg-slate-800 dark:bg-[#262626] dark:hover:bg-[#333333] text-white dark:text-white border border-slate-900 dark:border-[#3A3A3A] shadow-xs",
  outline:
    "bg-white hover:bg-slate-50 active:bg-slate-100 dark:bg-[#161616] dark:hover:bg-[#222222] dark:active:bg-[#2A2A2A] text-slate-700 dark:text-neutral-200 border border-slate-200 hover:border-slate-300 dark:border-[#2E2E2E] dark:hover:border-[#444444] shadow-2xs",
  ghost:
    "bg-transparent hover:bg-slate-100 dark:hover:bg-[#222222] text-slate-600 hover:text-slate-900 dark:text-neutral-400 dark:hover:text-white border border-transparent",
  "subtle-blue":
    "bg-blue-50 hover:bg-blue-100/80 dark:bg-white/10 dark:hover:bg-white/15 text-blue-700 dark:text-white border border-blue-200/80 dark:border-white/20",
  danger:
    "bg-rose-600 hover:bg-rose-700 dark:bg-rose-600/90 dark:hover:bg-rose-600 text-white border border-rose-600 dark:border-rose-500 shadow-xs",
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
  neutral:
    "bg-slate-100 text-slate-700 border-slate-200/70 dark:bg-[#222222] dark:text-neutral-300 dark:border-[#333333]",
  blue:
    "bg-blue-50 text-blue-700 border-blue-200/80 dark:bg-white/10 dark:text-white dark:border-white/20",
  emerald:
    "bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-500/15 dark:text-emerald-400 dark:border-emerald-500/30",
  amber:
    "bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30",
  rose:
    "bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-500/15 dark:text-rose-400 dark:border-rose-500/30",
  indigo:
    "bg-indigo-50 text-indigo-700 border-indigo-200/80 dark:bg-white/10 dark:text-neutral-200 dark:border-white/20",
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
      className={`bg-white dark:bg-[#161616] border border-slate-200/90 dark:border-[#2A2A2A] rounded-xl shadow-xs transition-colors duration-200 ${className}`}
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
    <div className="inline-flex items-center rounded-lg bg-slate-100/90 dark:bg-[#0A0A0A] p-0.5 border border-slate-200/80 dark:border-[#2A2A2A]">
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
                ? "bg-white dark:bg-[#262626] text-slate-900 dark:text-white shadow-xs ring-1 ring-slate-200/60 dark:ring-[#3A3A3A]"
                : "text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white"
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
  "border border-slate-200 dark:border-[#2E2E2E] hover:border-slate-300 dark:hover:border-[#444444] focus:border-blue-500 dark:focus:border-white/70 focus:ring-2 focus:ring-blue-500/15 dark:focus:ring-white/15 bg-white dark:bg-[#1C1C1C] text-slate-900 dark:text-neutral-100 placeholder:text-slate-400 dark:placeholder:text-neutral-500 outline-none transition-all";

export const SELECT_FIELD_CLASS =
  "border border-slate-200 dark:border-[#2E2E2E] hover:border-slate-300 dark:hover:border-[#444444] focus:border-blue-500 dark:focus:border-white/70 focus:ring-2 focus:ring-blue-500/15 dark:focus:ring-white/15 bg-white dark:bg-[#1C1C1C] text-slate-800 dark:text-neutral-100 dark:[color-scheme:dark] outline-none cursor-pointer transition-all";
