"use client";

import React, { useEffect, useRef, useState } from "react";
import { CheckCircle2, Eraser, PenTool, Type } from "lucide-react";
import { createPlaceholderSignatureDataUrl } from "@/lib/geopermits/mockData";
import { INPUT_FIELD_CLASS, SegmentedControl } from "./ui/Primitives";

interface SignaturePadFieldProps {
  label: string;
  required?: boolean;
  value: string;
  imagePathValue?: string;
  error?: string;
  onChange: (signerName: string, imageDataUrl: string) => void;
}

export function SignaturePadField({
  label,
  required,
  value,
  imagePathValue,
  error,
  onChange,
}: SignaturePadFieldProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [mode, setMode] = useState<"type" | "draw">("type");
  const [drawing, setDrawing] = useState(false);

  useEffect(() => {
    if (mode !== "draw") return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
  }, [mode]);

  const getCoords = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    if ("touches" in e) {
      return {
        x: e.touches[0].clientX - rect.left,
        y: e.touches[0].clientY - rect.top,
      };
    }
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const startDraw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const { x, y } = getCoords(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    setDrawing(true);
  };

  const moveDraw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!drawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const { x, y } = getCoords(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const endDraw = () => {
    if (!drawing) return;
    setDrawing(false);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL("image/png");
    onChange(value || "Signed Electronically", dataUrl);
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext("2d");
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
    onChange("", "");
  };

  return (
    <div className="space-y-2 animate-field-in">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[15px] font-medium text-slate-800 dark:text-zinc-200">
          {label} {required && <span className="text-rose-500 dark:text-rose-400">*</span>}
        </span>
        <SegmentedControl
          size="xs"
          value={mode}
          onChange={setMode}
          options={[
            {
              value: "type",
              label: (
                <>
                  <Type className="w-3 h-3" /> Type
                </>
              ),
            },
            {
              value: "draw",
              label: (
                <>
                  <PenTool className="w-3 h-3" /> Draw
                </>
              ),
            },
          ]}
        />
      </div>

      {mode === "type" ? (
        <div
          className={`rounded-lg border bg-white dark:bg-[#111111] px-3.5 py-2.5 transition-all ${
            error
              ? "border-rose-400 dark:border-rose-500 ring-2 ring-rose-500/15"
              : "border-slate-200 dark:border-[#242424] hover:border-slate-300 dark:hover:border-[#3A3A3A] focus-within:border-blue-500 dark:focus-within:border-[#525252] focus-within:ring-2 focus-within:ring-blue-500/15 dark:focus-within:ring-white/10"
          }`}
        >
          <input
            type="text"
            value={value}
            placeholder="Type full legal name to sign"
            onChange={(e) => {
              const name = e.target.value;
              onChange(name, name.trim() ? createPlaceholderSignatureDataUrl(name) : "");
            }}
            className="w-full text-[15px] text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 outline-none bg-transparent"
          />
          {value && (
            <div className="mt-2.5 pt-2.5 border-t border-slate-100 dark:border-[#242424] flex flex-wrap items-center justify-between gap-2">
              <span className="font-serif italic text-lg text-slate-800 dark:text-[#EDEDED]">
                {value}
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/70 dark:border-emerald-500/30 px-2 py-0.5 rounded-full">
                <CheckCircle2 className="w-3 h-3" /> Signature generated
              </span>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          {/* Keep drawing pad surface light so dark ink signatures remain visible on white PDFs */}
          <div className="relative border border-slate-200 dark:border-[#242424] rounded-lg bg-white overflow-hidden shadow-2xs">
            <canvas
              ref={canvasRef}
              width={480}
              height={120}
              onMouseDown={startDraw}
              onMouseMove={moveDraw}
              onMouseUp={endDraw}
              onMouseLeave={endDraw}
              onTouchStart={startDraw}
              onTouchMove={moveDraw}
              onTouchEnd={endDraw}
              className="w-full h-28 cursor-crosshair touch-none bg-[radial-gradient(#e2e8f0_1px,transparent_1px)] [background-size:12px_12px]"
            />
            <button
              type="button"
              onClick={clearCanvas}
              className="absolute top-2 right-2 inline-flex items-center gap-1 text-[11px] font-medium bg-white/95 border border-slate-200 rounded-md px-2 py-1 text-slate-600 hover:text-slate-900 hover:bg-slate-50 shadow-2xs cursor-pointer transition-colors"
            >
              <Eraser className="w-3 h-3" /> Clear
            </button>
          </div>
          <input
            type="text"
            value={value}
            placeholder="Signer printed name"
            onChange={(e) => onChange(e.target.value, imagePathValue || "")}
            className={`w-full rounded-lg px-3.5 py-2 text-[15px] ${INPUT_FIELD_CLASS}`}
          />
        </div>
      )}

      {error && <p className="text-[13px] font-medium text-rose-600 dark:text-rose-400">{error}</p>}
    </div>
  );
}
