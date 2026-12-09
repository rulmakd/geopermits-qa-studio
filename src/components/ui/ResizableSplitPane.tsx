"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";

interface ResizableSplitPaneProps {
  left: React.ReactNode;
  right: React.ReactNode;
  storageKey?: string;
  defaultRatio?: number;
  minRatio?: number;
  maxRatio?: number;
  onResizeEnd?: () => void;
  className?: string;
}

export function ResizableSplitPane({
  left,
  right,
  storageKey,
  defaultRatio = 52,
  minRatio = 25,
  maxRatio = 75,
  onResizeEnd,
  className = "",
}: ResizableSplitPaneProps) {
  const [ratio, setRatio] = useState<number>(defaultRatio);
  const [isDragging, setIsDragging] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!storageKey || typeof window === "undefined") return;
    const saved = window.localStorage.getItem(storageKey);
    if (saved) {
      const parsed = Number(saved);
      if (!Number.isNaN(parsed) && parsed >= minRatio && parsed <= maxRatio) {
        setRatio(parsed);
      }
    }
  }, [storageKey, minRatio, maxRatio]);

  const persistRatio = useCallback(
    (next: number) => {
      if (!storageKey || typeof window === "undefined") return;
      try {
        window.localStorage.setItem(storageKey, String(Math.round(next * 10) / 10));
      } catch {
        // Ignore storage errors
      }
    },
    [storageKey]
  );

  useEffect(() => {
    if (!isDragging) return;

    const handlePointerMove = (e: MouseEvent | TouchEvent) => {
      const container = containerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0) return;

      const clientX = "touches" in e ? e.touches[0].clientX : e.clientX;
      const rawPct = ((clientX - rect.left) / rect.width) * 100;
      const clamped = Math.min(maxRatio, Math.max(minRatio, rawPct));
      setRatio(clamped);
    };

    const handlePointerUp = () => {
      setIsDragging(false);
      setRatio((curr) => {
        persistRatio(curr);
        return curr;
      });
      onResizeEnd?.();
    };

    window.addEventListener("mousemove", handlePointerMove);
    window.addEventListener("mouseup", handlePointerUp);
    window.addEventListener("touchmove", handlePointerMove);
    window.addEventListener("touchend", handlePointerUp);

    return () => {
      window.removeEventListener("mousemove", handlePointerMove);
      window.removeEventListener("mouseup", handlePointerUp);
      window.removeEventListener("touchmove", handlePointerMove);
      window.removeEventListener("touchend", handlePointerUp);
    };
  }, [isDragging, minRatio, maxRatio, persistRatio, onResizeEnd]);

  const handleDoubleClick = () => {
    setRatio(defaultRatio);
    persistRatio(defaultRatio);
    onResizeEnd?.();
  };

  return (
    <div
      ref={containerRef}
      className={`flex flex-col lg:flex-row w-full h-full min-h-0 relative ${className}`}
    >
      {/* Drag overlay prevents Monaco or iframes from capturing pointer events */}
      {isDragging && <div className="fixed inset-0 z-50 cursor-col-resize select-none" />}

      {/* Left Pane */}
      <div
        style={{ "--split-left": `${ratio}%` } as React.CSSProperties}
        className="w-full lg:w-[var(--split-left)] h-[52vh] lg:h-full min-w-0 min-h-0 flex flex-col shrink-0"
      >
        {left}
      </div>

      {/* Desktop Resizable Splitter Handle */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize editor and preview panes"
        onMouseDown={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onTouchStart={() => setIsDragging(true)}
        onDoubleClick={handleDoubleClick}
        title="Drag to resize · Double-click to reset"
        className={`hidden lg:flex w-1.5 shrink-0 cursor-col-resize items-center justify-center group transition-colors select-none relative z-10 ${
          isDragging
            ? "bg-blue-500/80 dark:bg-[#EDEDED]"
            : "bg-slate-200/80 dark:bg-[#1A1A1A] hover:bg-blue-400/70 dark:hover:bg-[#3A3A3A]"
        }`}
      >
        <div
          className={`w-0.5 h-8 rounded-full transition-colors ${
            isDragging
              ? "bg-white dark:bg-black"
              : "bg-slate-400/70 dark:bg-[#525252] group-hover:bg-white"
          }`}
        />
      </div>

      {/* Mobile/Tablet Horizontal Divider */}
      <div className="lg:hidden h-1.5 bg-slate-200/80 dark:bg-[#1F1F1F] shrink-0" />

      {/* Right Pane */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col">
        {right}
      </div>
    </div>
  );
}
