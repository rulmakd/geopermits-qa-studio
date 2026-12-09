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
    "bg-blue-600 hover:bg-blue-700 active:bg-blue-800 dark:bg-[#EDEDED] dark:hover:bg-white dark:active:bg-[#D4D4D4] text-white dark:text-[#0A0A0A] border border-blue-600 dark:border-[#EDEDED] shadow-xs dark:shadow-none",
  secondary:
    "bg-slate-900 hover:bg-slate-800 dark:bg-[#1A1A1A] dark:hover:bg-[#242424] text-white dark:text-[#EDEDED] border border-slate-900 dark:border-[#2E2E2E] shadow-xs dark:shadow-none",
  outline:
    "bg-white hover:bg-slate-50 active:bg-slate-100 dark:bg-[#0A0A0A] dark:hover:bg-[#161616] dark:active:bg-[#1F1F1F] text-slate-700 dark:text-[#EDEDED] border border-slate-200 hover:border-slate-300 dark:border-[#242424] dark:hover:border-[#3A3A3A] shadow-2xs dark:shadow-none",
  ghost:
    "bg-transparent hover:bg-slate-100 dark:hover:bg-[#161616] text-slate-600 hover:text-slate-900 dark:text-[#888888] dark:hover:text-[#EDEDED] border border-transparent",
  "subtle-blue":
    "bg-blue-50 hover:bg-blue-100/80 dark:bg-[#141414] dark:hover:bg-[#1F1F1F] text-blue-700 dark:text-[#EDEDED] border border-blue-200/80 dark:border-[#2E2E2E]",
  danger:
    "bg-rose-600 hover:bg-rose-700 dark:bg-rose-600/90 dark:hover:bg-rose-600 text-white border border-rose-600 dark:border-rose-500 shadow-xs dark:shadow-none",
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
    "bg-slate-100 text-slate-700 border-slate-200/70 dark:bg-[#141414] dark:text-[#A1A1AA] dark:border-[#242424]",
  blue:
    "bg-blue-50 text-blue-700 border-blue-200/80 dark:bg-[#1A1A1A] dark:text-[#EDEDED] dark:border-[#2E2E2E]",
  emerald:
    "bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/25",
  amber:
    "bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-500/10 dark:text-amber-300 dark:border-amber-500/25",
  rose:
    "bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/25",
  indigo:
    "bg-indigo-50 text-indigo-700 border-indigo-200/80 dark:bg-[#141414] dark:text-[#D4D4D8] dark:border-[#2E2E2E]",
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
      className={`bg-white dark:bg-[#0A0A0A] border border-slate-200/90 dark:border-[#242424] rounded-xl shadow-xs dark:shadow-none transition-colors duration-200 ${className}`}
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
    <div className="inline-flex items-center rounded-lg bg-slate-100/90 dark:bg-black p-0.5 border border-slate-200/80 dark:border-[#242424]">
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
                ? "bg-white dark:bg-[#1A1A1A] text-slate-900 dark:text-[#EDEDED] shadow-xs dark:shadow-none ring-1 ring-slate-200/60 dark:ring-[#2E2E2E]"
                : "text-slate-600 dark:text-[#888888] hover:text-slate-900 dark:hover:text-[#EDEDED]"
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
  "border border-slate-200 dark:border-[#242424] hover:border-slate-300 dark:hover:border-[#3A3A3A] focus:border-blue-500 dark:focus:border-[#525252] focus:ring-2 focus:ring-blue-500/15 dark:focus:ring-white/10 bg-white dark:bg-[#0A0A0A] text-slate-900 dark:text-[#EDEDED] placeholder:text-slate-400 dark:placeholder:text-[#666666] outline-none transition-all";

export const SELECT_FIELD_CLASS =
  "border border-slate-200 dark:border-[#242424] hover:border-slate-300 dark:hover:border-[#3A3A3A] focus:border-blue-500 dark:focus:border-[#525252] focus:ring-2 focus:ring-blue-500/15 dark:focus:ring-white/10 bg-white dark:bg-[#0A0A0A] text-slate-800 dark:text-[#EDEDED] dark:[color-scheme:dark] outline-none cursor-pointer transition-all";
