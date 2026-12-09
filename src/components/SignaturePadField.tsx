"use client";

import React, { useEffect, useRef, useState } from "react";
import { Eraser, PenTool, Type } from "lucide-react";
import { createPlaceholderSignatureDataUrl } from "@/lib/geopermits/mockData";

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
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-slate-600">
          {label} {required && <span className="text-red-600">*</span>}
        </span>
        <div className="flex items-center gap-1 text-xs">
          <button
            type="button"
            onClick={() => setMode("type")}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border ${
              mode === "type"
                ? "bg-[#1976d2] text-white border-[#1976d2]"
                : "bg-white text-slate-600 border-slate-300 hover:bg-slate-50"
            }`}
          >
            <Type className="w-3.5 h-3.5" /> Type
          </button>
          <button
            type="button"
            onClick={() => setMode("draw")}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border ${
              mode === "draw"
                ? "bg-[#1976d2] text-white border-[#1976d2]"
                : "bg-white text-slate-600 border-slate-300 hover:bg-slate-50"
            }`}
          >
            <PenTool className="w-3.5 h-3.5" /> Draw
          </button>
        </div>
      </div>

      {mode === "type" ? (
        <div
          className={`relative border rounded bg-white px-3 py-2.5 ${
            error ? "border-red-500" : "border-slate-400 focus-within:border-[#1976d2]"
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
            className="w-full text-sm text-slate-800 outline-none bg-transparent"
          />
          {value && (
            <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between">
              <span className="font-serif italic text-lg text-slate-800">{value}</span>
              <span className="text-[11px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                Signature image generated
              </span>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          <div className="relative border border-slate-400 rounded bg-white overflow-hidden">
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
              className="w-full h-28 cursor-crosshair touch-none"
            />
            <button
              type="button"
              onClick={clearCanvas}
              className="absolute top-2 right-2 inline-flex items-center gap-1 text-xs bg-white/90 border border-slate-300 rounded px-2 py-1 text-slate-600 hover:bg-slate-50"
            >
              <Eraser className="w-3.5 h-3.5" /> Clear
            </button>
          </div>
          <input
            type="text"
            value={value}
            placeholder="Signer printed name"
            onChange={(e) => onChange(e.target.value, imagePathValue || "")}
            className="w-full border border-slate-300 rounded px-3 py-1.5 text-xs text-slate-800 outline-none focus:border-[#1976d2]"
          />
        </div>
      )}

      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}
