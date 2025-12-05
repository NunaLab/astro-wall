"use client";

import { useRef, useState, useCallback, useEffect } from "react";
import type { Pixel, CanvasState } from "@/types";

interface PixelCanvasProps {
  width: number;
  height: number;
  pixels: Map<string, Pixel>;
  selectedPixel: { x: number; y: number } | null;
  onPixelSelect: (x: number, y: number) => void;
  onPixelHover: (x: number, y: number) => void;
}

const PIXEL_SIZE = 10; // Tamaño base de cada pixel
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 10;

export function PixelCanvas({
  width,
  height,
  pixels,
  selectedPixel,
  onPixelSelect,
  onPixelHover,
}: PixelCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const [canvasState, setCanvasState] = useState<CanvasState>({
    zoom: 1,
    offsetX: 0,
    offsetY: 0,
    selectedPixel: null,
  });

  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [hoveredPixel, setHoveredPixel] = useState<{ x: number; y: number } | null>(null);

  // Convertir coordenadas del mouse a coordenadas del canvas
  const screenToCanvas = useCallback(
    (screenX: number, screenY: number) => {
      const x = Math.floor((screenX - canvasState.offsetX) / (PIXEL_SIZE * canvasState.zoom));
      const y = Math.floor((screenY - canvasState.offsetY) / (PIXEL_SIZE * canvasState.zoom));
      return { x, y };
    },
    [canvasState.offsetX, canvasState.offsetY, canvasState.zoom]
  );

  // Obtener color del pixel (hex number a CSS)
  const getPixelColor = useCallback(
    (x: number, y: number): string => {
      const key = `${x},${y}`;
      const pixel = pixels.get(key);
      if (pixel) {
        const hex = pixel.color.toString(16).padStart(6, "0");
        return `#${hex}`;
      }
      // Color por defecto (gris claro para pixels sin dueño)
      return "#f0f0f0";
    },
    [pixels]
  );

  // Renderizar canvas
  const render = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const { zoom, offsetX, offsetY } = canvasState;
    const pixelRenderSize = PIXEL_SIZE * zoom;

    // Limpiar canvas
    ctx.fillStyle = "#1a1a2e";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Calcular rango visible
    const startX = Math.max(0, Math.floor(-offsetX / pixelRenderSize));
    const startY = Math.max(0, Math.floor(-offsetY / pixelRenderSize));
    const endX = Math.min(width, Math.ceil((canvas.width - offsetX) / pixelRenderSize));
    const endY = Math.min(height, Math.ceil((canvas.height - offsetY) / pixelRenderSize));

    // Dibujar pixels
    for (let x = startX; x < endX; x++) {
      for (let y = startY; y < endY; y++) {
        const screenX = x * pixelRenderSize + offsetX;
        const screenY = y * pixelRenderSize + offsetY;

        ctx.fillStyle = getPixelColor(x, y);
        ctx.fillRect(screenX, screenY, pixelRenderSize - 1, pixelRenderSize - 1);
      }
    }

    // Dibujar grid si el zoom es suficiente
    if (zoom >= 2) {
      ctx.strokeStyle = "rgba(255, 255, 255, 0.1)";
      ctx.lineWidth = 1;

      for (let x = startX; x <= endX; x++) {
        const screenX = x * pixelRenderSize + offsetX;
        ctx.beginPath();
        ctx.moveTo(screenX, 0);
        ctx.lineTo(screenX, canvas.height);
        ctx.stroke();
      }

      for (let y = startY; y <= endY; y++) {
        const screenY = y * pixelRenderSize + offsetY;
        ctx.beginPath();
        ctx.moveTo(0, screenY);
        ctx.lineTo(canvas.width, screenY);
        ctx.stroke();
      }
    }

    // Dibujar pixel seleccionado
    if (selectedPixel) {
      const screenX = selectedPixel.x * pixelRenderSize + offsetX;
      const screenY = selectedPixel.y * pixelRenderSize + offsetY;

      ctx.strokeStyle = "#00ff88";
      ctx.lineWidth = 3;
      ctx.strokeRect(screenX - 1, screenY - 1, pixelRenderSize + 1, pixelRenderSize + 1);
    }

    // Dibujar pixel hover
    if (hoveredPixel && (!selectedPixel || hoveredPixel.x !== selectedPixel.x || hoveredPixel.y !== selectedPixel.y)) {
      const screenX = hoveredPixel.x * pixelRenderSize + offsetX;
      const screenY = hoveredPixel.y * pixelRenderSize + offsetY;

      ctx.strokeStyle = "rgba(255, 255, 255, 0.5)";
      ctx.lineWidth = 2;
      ctx.strokeRect(screenX, screenY, pixelRenderSize - 1, pixelRenderSize - 1);
    }
  }, [canvasState, width, height, pixels, selectedPixel, hoveredPixel, getPixelColor]);

  // Re-renderizar cuando cambia el estado
  useEffect(() => {
    render();
  }, [render]);

  // Ajustar tamaño del canvas al contenedor
  useEffect(() => {
    const handleResize = () => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) return;

      canvas.width = container.clientWidth;
      canvas.height = container.clientHeight;
      render();
    };

    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [render]);

  // Handlers de mouse
  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button === 0) {
      setIsDragging(true);
      setDragStart({ x: e.clientX - canvasState.offsetX, y: e.clientY - canvasState.offsetY });
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;

    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    if (isDragging) {
      setCanvasState((prev) => ({
        ...prev,
        offsetX: e.clientX - dragStart.x,
        offsetY: e.clientY - dragStart.y,
      }));
    } else {
      const { x, y } = screenToCanvas(mouseX, mouseY);
      if (x >= 0 && x < width && y >= 0 && y < height) {
        setHoveredPixel({ x, y });
        onPixelHover(x, y);
      } else {
        setHoveredPixel(null);
      }
    }
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const handleClick = (e: React.MouseEvent) => {
    if (isDragging) return;

    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;

    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    const { x, y } = screenToCanvas(mouseX, mouseY);

    if (x >= 0 && x < width && y >= 0 && y < height) {
      onPixelSelect(x, y);
    }
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();

    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;

    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    const zoomFactor = e.deltaY > 0 ? 0.9 : 1.1;
    const newZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, canvasState.zoom * zoomFactor));

    // Zoom hacia el cursor
    const scale = newZoom / canvasState.zoom;
    const newOffsetX = mouseX - (mouseX - canvasState.offsetX) * scale;
    const newOffsetY = mouseY - (mouseY - canvasState.offsetY) * scale;

    setCanvasState((prev) => ({
      ...prev,
      zoom: newZoom,
      offsetX: newOffsetX,
      offsetY: newOffsetY,
    }));
  };

  // Reset view
  const resetView = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const canvasWidth = width * PIXEL_SIZE;
    const canvasHeight = height * PIXEL_SIZE;
    const zoom = Math.min(canvas.width / canvasWidth, canvas.height / canvasHeight) * 0.9;

    setCanvasState({
      zoom,
      offsetX: (canvas.width - canvasWidth * zoom) / 2,
      offsetY: (canvas.height - canvasHeight * zoom) / 2,
      selectedPixel: null,
    });
  };

  return (
    <div className="relative w-full h-full">
      <div
        ref={containerRef}
        className="w-full h-full overflow-hidden bg-[#1a1a2e] cursor-crosshair"
        onMouseLeave={() => setHoveredPixel(null)}
      >
        <canvas
          ref={canvasRef}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onClick={handleClick}
          onWheel={handleWheel}
          className="touch-none"
        />
      </div>

      {/* Controles */}
      <div className="absolute bottom-4 right-4 flex gap-2">
        <button
          onClick={() => setCanvasState((prev) => ({ ...prev, zoom: Math.min(MAX_ZOOM, prev.zoom * 1.2) }))}
          className="bg-white/10 hover:bg-white/20 text-white px-3 py-2 rounded-lg backdrop-blur"
        >
          +
        </button>
        <button
          onClick={() => setCanvasState((prev) => ({ ...prev, zoom: Math.max(MIN_ZOOM, prev.zoom / 1.2) }))}
          className="bg-white/10 hover:bg-white/20 text-white px-3 py-2 rounded-lg backdrop-blur"
        >
          -
        </button>
        <button
          onClick={resetView}
          className="bg-white/10 hover:bg-white/20 text-white px-3 py-2 rounded-lg backdrop-blur"
        >
          Reset
        </button>
      </div>

      {/* Info del pixel hover */}
      {hoveredPixel && (
        <div className="absolute top-4 left-4 bg-black/80 text-white px-3 py-2 rounded-lg backdrop-blur text-sm">
          <span className="text-gray-400">Posición:</span> ({hoveredPixel.x}, {hoveredPixel.y})
          <span className="ml-3 text-gray-400">Zoom:</span> {(canvasState.zoom * 100).toFixed(0)}%
        </div>
      )}
    </div>
  );
}
