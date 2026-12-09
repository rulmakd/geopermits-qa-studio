"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";

export interface DropdownMenuItem {
  id: string;
  label: string;
  description?: string;
  icon?: React.ReactNode;
  shortcut?: string;
  active?: boolean;
  disabled?: boolean;
  tone?: "default" | "danger" | "blue";
  badge?: string | number;
  onClick: () => void;
}

export interface DropdownMenuSection {
  title?: string;
  items: DropdownMenuItem[];
}

interface DropdownMenuProps {
  trigger: (open: boolean) => React.ReactNode;
  sections: DropdownMenuSection[];
  align?: "left" | "right";
  widthClass?: string;
}

export function DropdownMenu({
  trigger,
  sections,
  align = "right",
  widthClass = "w-60",
}: DropdownMenuProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleKey);
    return () => {
      window.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  return (
    <div className="relative inline-flex" ref={containerRef}>
      <div onClick={() => setOpen((v) => !v)} className="inline-flex">
        {trigger(open)}
      </div>

      {open && (
        <div
          role="menu"
          className={`absolute top-full mt-1.5 ${
            align === "right" ? "right-0" : "left-0"
          } ${widthClass} max-h-[min(75vh,480px)] overflow-y-auto bg-white dark:bg-[#141418] border border-slate-200 dark:border-zinc-800 rounded-xl shadow-xl shadow-slate-900/10 dark:shadow-black/50 z-50 p-1.5 animate-field-in`}
        >
          {sections.map((section, sIdx) => (
            <div
              key={sIdx}
              className={
                sIdx > 0
                  ? "mt-1.5 pt-1.5 border-t border-slate-100 dark:border-zinc-800/80"
                  : ""
              }
            >
              {section.title && (
                <div className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                  {section.title}
                </div>
              )}
              <div className="space-y-0.5">
                {section.items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="menuitem"
                    disabled={item.disabled}
                    onClick={() => {
                      if (item.disabled) return;
                      item.onClick();
                      setOpen(false);
                    }}
                    className={`w-full text-left px-2.5 py-2 rounded-lg flex items-center justify-between gap-2.5 text-[14px] transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                      item.tone === "danger"
                        ? "text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                        : item.tone === "blue"
                        ? "text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-500/15"
                        : item.active
                        ? "bg-blue-50/80 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 font-medium"
                        : "text-slate-700 dark:text-zinc-200 hover:bg-slate-100/80 dark:hover:bg-zinc-800/80"
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      {item.icon && (
                        <span
                          className={`shrink-0 ${
                            item.tone === "danger"
                              ? "text-rose-500 dark:text-rose-400"
                              : item.active || item.tone === "blue"
                              ? "text-blue-600 dark:text-blue-400"
                              : "text-slate-400 dark:text-zinc-400"
                          }`}
                        >
                          {item.icon}
                        </span>
                      )}
                      <span className="min-w-0">
                        <span className="block truncate leading-tight">{item.label}</span>
                        {item.description && (
                          <span className="block text-[12px] text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                            {item.description}
                          </span>
                        )}
                      </span>
                    </span>

                    <span className="flex items-center gap-1.5 shrink-0">
                      {item.badge !== undefined && (
                        <span className="px-1.5 py-0.5 rounded-full bg-blue-600 text-white text-[11px] font-semibold leading-none">
                          {item.badge}
                        </span>
                      )}
                      {item.shortcut && (
                        <kbd className="text-[11px] font-mono text-slate-400 dark:text-zinc-500 bg-slate-100 dark:bg-zinc-800/90 px-1.5 py-0.5 rounded">
                          {item.shortcut}
                        </kbd>
                      )}
                      {item.active && (
                        <Check className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                      )}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function DropdownTriggerButton({
  label,
  icon,
  open,
  variant = "outline",
  badge,
}: {
  label: string;
  icon?: React.ReactNode;
  open: boolean;
  variant?: "outline" | "secondary" | "subtle-blue";
  badge?: string | number;
}) {
  const variantCls =
    variant === "subtle-blue"
      ? "bg-blue-50 hover:bg-blue-100/80 dark:bg-blue-500/15 dark:hover:bg-blue-500/25 text-blue-700 dark:text-blue-300 border-blue-200/80 dark:border-blue-500/30"
      : variant === "secondary"
      ? "bg-slate-100 hover:bg-slate-200/80 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-900 dark:text-zinc-100 border-slate-200 dark:border-zinc-700"
      : "bg-white hover:bg-slate-50 dark:bg-zinc-900/90 dark:hover:bg-zinc-800 text-slate-700 dark:text-zinc-200 border-slate-200 hover:border-slate-300 dark:border-zinc-800 dark:hover:border-zinc-700";

  return (
    <button
      type="button"
      aria-expanded={open}
      className={`inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-lg border text-[14px] font-medium transition-all duration-150 cursor-pointer whitespace-nowrap shadow-2xs ${variantCls}`}
    >
      {icon && <span className="shrink-0">{icon}</span>}
      <span>{label}</span>
      {badge !== undefined && (
        <span className="px-1.5 py-0.5 rounded-full bg-blue-600 text-white text-[11px] font-semibold leading-none">
          {badge}
        </span>
      )}
      <ChevronDown
        className={`w-3.5 h-3.5 opacity-60 transition-transform duration-150 ${
          open ? "rotate-180" : ""
        }`}
      />
    </button>
  );
}
