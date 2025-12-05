'use client';

// =============================================================================
// Pixel Canvas Component - Main interactive canvas
// =============================================================================

import {
  useRef,
  useEffect,
  useCallback,
  useState,
  MouseEvent as ReactMouseEvent,
  WheelEvent as ReactWheelEvent,
} from 'react';
import { usePixels } from '@/core/providers/PixelProvider';
import {
  PIXEL_SIZE_BASE,
  MIN_ZOOM,
  MAX_ZOOM,
  DEFAULT_PIXEL_COLOR,
} from '@/core/config/constants';
import { cn } from '@/shared/utils/cn';

interface CanvasState {
  zoom: number;
  offsetX: number;
  offsetY: number;
}

export function PixelCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const { state: pixelState, selectPixel, loadPixelsInRange } = usePixels();

  // Canvas state
  const [canvasState, setCanvasState] = useState<CanvasState>({
    zoom: 1,
    offsetX: 0,
    offsetY: 0,
  });

  // Interaction state
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [hoveredPixel, setHoveredPixel] = useState<{ x: number; y: number } | null>(null);

  const { gridConfig, pixels, selectedPixel } = pixelState;
  const { zoom, offsetX, offsetY } = canvasState;

  // Calculate pixel size based on zoom
  const pixelSize = PIXEL_SIZE_BASE * zoom;

  // Convert screen coordinates to grid coordinates
  const screenToGrid = useCallback(
    (screenX: number, screenY: number): { x: number; y: number } | null => {
      if (!gridConfig) return null;

      const canvas = canvasRef.current;
      if (!canvas) return null;

      const rect = canvas.getBoundingClientRect();
      const canvasX = screenX - rect.left;
      const canvasY = screenY - rect.top;

      const gridX = Math.floor((canvasX - offsetX) / pixelSize);
      const gridY = Math.floor((canvasY - offsetY) / pixelSize);

      // Check bounds
      if (gridX < 0 || gridX >= gridConfig.width || gridY < 0 || gridY >= gridConfig.height) {
        return null;
      }

      return { x: gridX, y: gridY };
    },
    [gridConfig, offsetX, offsetY, pixelSize]
  );

  // Get visible viewport
  const getViewport = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !gridConfig) return null;

    const startX = Math.max(0, Math.floor(-offsetX / pixelSize));
    const startY = Math.max(0, Math.floor(-offsetY / pixelSize));
    const endX = Math.min(
      gridConfig.width - 1,
      Math.ceil((canvas.width - offsetX) / pixelSize)
    );
    const endY = Math.min(
      gridConfig.height - 1,
      Math.ceil((canvas.height - offsetY) / pixelSize)
    );

    return { startX, startY, endX, endY };
  }, [gridConfig, offsetX, offsetY, pixelSize]);

  // Draw canvas
  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || !gridConfig) return;

    // Clear canvas with dark background
    ctx.fillStyle = '#0F0F0F';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const viewport = getViewport();
    if (!viewport) return;

    const { startX, startY, endX, endY } = viewport;

    // Draw pixels
    for (let y = startY; y <= endY; y++) {
      for (let x = startX; x <= endX; x++) {
        const pixel = pixels.get(`${x},${y}`);
        const color = pixel?.color ?? DEFAULT_PIXEL_COLOR;

        const screenX = x * pixelSize + offsetX;
        const screenY = y * pixelSize + offsetY;

        // Draw pixel
        ctx.fillStyle = `#${color.toString(16).padStart(6, '0')}`;
        ctx.fillRect(screenX, screenY, pixelSize, pixelSize);
      }
    }

    // Draw grid lines (only at higher zoom levels)
    if (zoom >= 2) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
      ctx.lineWidth = 1;

      for (let x = startX; x <= endX + 1; x++) {
        const screenX = Math.floor(x * pixelSize + offsetX) + 0.5;
        ctx.beginPath();
        ctx.moveTo(screenX, startY * pixelSize + offsetY);
        ctx.lineTo(screenX, (endY + 1) * pixelSize + offsetY);
        ctx.stroke();
      }

      for (let y = startY; y <= endY + 1; y++) {
        const screenY = Math.floor(y * pixelSize + offsetY) + 0.5;
        ctx.beginPath();
        ctx.moveTo(startX * pixelSize + offsetX, screenY);
        ctx.lineTo((endX + 1) * pixelSize + offsetX, screenY);
        ctx.stroke();
      }
    }

    // Draw hovered pixel highlight
    if (hoveredPixel) {
      const screenX = hoveredPixel.x * pixelSize + offsetX;
      const screenY = hoveredPixel.y * pixelSize + offsetY;

      ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
      ctx.fillRect(screenX, screenY, pixelSize, pixelSize);
    }

    // Draw selected pixel highlight
    if (selectedPixel) {
      const screenX = selectedPixel.x * pixelSize + offsetX;
      const screenY = selectedPixel.y * pixelSize + offsetY;

      ctx.strokeStyle = '#22C55E';
      ctx.lineWidth = 3;
      ctx.strokeRect(screenX, screenY, pixelSize, pixelSize);
    }
  }, [gridConfig, pixels, selectedPixel, hoveredPixel, zoom, offsetX, offsetY, pixelSize, getViewport]);

  // Resize canvas to container
  const resizeCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const rect = container.getBoundingClientRect();
    canvas.width = rect.width;
    canvas.height = rect.height;
    draw();
  }, [draw]);

  // Handle resize
  useEffect(() => {
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);
    return () => window.removeEventListener('resize', resizeCanvas);
  }, [resizeCanvas]);

  // Redraw on state change
  useEffect(() => {
    draw();
  }, [draw]);

  // Load visible pixels when viewport changes (debounced)
  useEffect(() => {
    if (!gridConfig) return;

    const canvas = canvasRef.current;
    if (!canvas || canvas.width === 0 || canvas.height === 0) return;

    const startX = Math.max(0, Math.floor(-offsetX / pixelSize));
    const startY = Math.max(0, Math.floor(-offsetY / pixelSize));
    const endX = Math.min(gridConfig.width - 1, Math.ceil((canvas.width - offsetX) / pixelSize));
    const endY = Math.min(gridConfig.height - 1, Math.ceil((canvas.height - offsetY) / pixelSize));

    // Debounce pixel loading
    const timeout = setTimeout(() => {
      loadPixelsInRange(startX, startY, endX, endY);
    }, 100);

    return () => clearTimeout(timeout);
  }, [gridConfig, zoom, offsetX, offsetY, pixelSize, loadPixelsInRange]);

  // Center canvas on mount
  useEffect(() => {
    if (!gridConfig) return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const centerX = (canvas.width - gridConfig.width * pixelSize) / 2;
    const centerY = (canvas.height - gridConfig.height * pixelSize) / 2;

    setCanvasState((prev) => ({
      ...prev,
      offsetX: centerX,
      offsetY: centerY,
    }));
  }, [gridConfig, pixelSize]);

  // Mouse event handlers
  const handleMouseDown = useCallback((e: ReactMouseEvent) => {
    if (e.button === 0) {
      setIsDragging(true);
      setDragStart({ x: e.clientX - offsetX, y: e.clientY - offsetY });
    }
  }, [offsetX, offsetY]);

  const handleMouseMove = useCallback(
    (e: ReactMouseEvent) => {
      // Update hovered pixel
      const gridPos = screenToGrid(e.clientX, e.clientY);
      setHoveredPixel(gridPos);

      // Handle dragging
      if (isDragging) {
        setCanvasState((prev) => ({
          ...prev,
          offsetX: e.clientX - dragStart.x,
          offsetY: e.clientY - dragStart.y,
        }));
      }
    },
    [isDragging, dragStart, screenToGrid]
  );

  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
  }, []);

  const handleMouseLeave = useCallback(() => {
    setIsDragging(false);
    setHoveredPixel(null);
  }, []);

  const handleClick = useCallback(
    (e: ReactMouseEvent) => {
      if (isDragging) return;

      const gridPos = screenToGrid(e.clientX, e.clientY);
      if (gridPos) {
        selectPixel(gridPos.x, gridPos.y);
      }
    },
    [isDragging, screenToGrid, selectPixel]
  );

  const handleWheel = useCallback(
    (e: ReactWheelEvent) => {
      e.preventDefault();

      const canvas = canvasRef.current;
      if (!canvas) return;

      const rect = canvas.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;

      // Calculate new zoom
      const zoomFactor = e.deltaY < 0 ? 1.1 : 0.9;
      const newZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom * zoomFactor));

      // Adjust offset to zoom towards mouse position
      const zoomRatio = newZoom / zoom;
      const newOffsetX = mouseX - (mouseX - offsetX) * zoomRatio;
      const newOffsetY = mouseY - (mouseY - offsetY) * zoomRatio;

      setCanvasState({
        zoom: newZoom,
        offsetX: newOffsetX,
        offsetY: newOffsetY,
      });
    },
    [zoom, offsetX, offsetY]
  );

  // Zoom controls
  const handleZoomIn = useCallback(() => {
    setCanvasState((prev) => ({
      ...prev,
      zoom: Math.min(MAX_ZOOM, prev.zoom * 1.2),
    }));
  }, []);

  const handleZoomOut = useCallback(() => {
    setCanvasState((prev) => ({
      ...prev,
      zoom: Math.max(MIN_ZOOM, prev.zoom / 1.2),
    }));
  }, []);

  const handleZoomReset = useCallback(() => {
    if (!gridConfig) return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const newZoom = 1;
    const newPixelSize = PIXEL_SIZE_BASE * newZoom;
    const centerX = (canvas.width - gridConfig.width * newPixelSize) / 2;
    const centerY = (canvas.height - gridConfig.height * newPixelSize) / 2;

    setCanvasState({
      zoom: newZoom,
      offsetX: centerX,
      offsetY: centerY,
    });
  }, [gridConfig]);

  return (
    <div ref={containerRef} className="relative w-full h-full overflow-hidden bg-[var(--color-canvas-background)]">
      <canvas
        ref={canvasRef}
        className={cn('absolute inset-0', isDragging ? 'cursor-grabbing' : 'cursor-crosshair')}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseLeave}
        onClick={handleClick}
        onWheel={handleWheel}
      />

      {/* Zoom Controls */}
      <div className="absolute bottom-4 right-4 flex flex-col gap-1">
        <button
          onClick={handleZoomIn}
          className={cn(
            'w-8 h-8',
            'flex items-center justify-center',
            'bg-[var(--color-surface)] border border-[var(--color-border)]',
            'rounded-[var(--radius-md)]',
            'text-[var(--color-text-primary)]',
            'hover:bg-[var(--color-surface-elevated)]',
            'transition-colors'
          )}
          title="Zoom In"
        >
          +
        </button>
        <button
          onClick={handleZoomReset}
          className={cn(
            'w-8 h-8',
            'flex items-center justify-center',
            'bg-[var(--color-surface)] border border-[var(--color-border)]',
            'rounded-[var(--radius-md)]',
            'text-xs text-[var(--color-text-secondary)]',
            'hover:bg-[var(--color-surface-elevated)]',
            'transition-colors'
          )}
          title="Reset Zoom"
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          onClick={handleZoomOut}
          className={cn(
            'w-8 h-8',
            'flex items-center justify-center',
            'bg-[var(--color-surface)] border border-[var(--color-border)]',
            'rounded-[var(--radius-md)]',
            'text-[var(--color-text-primary)]',
            'hover:bg-[var(--color-surface-elevated)]',
            'transition-colors'
          )}
          title="Zoom Out"
        >
          -
        </button>
      </div>

      {/* Coordinates Display */}
      {hoveredPixel && (
        <div
          className={cn(
            'absolute top-4 left-4',
            'px-2 py-1',
            'bg-[var(--color-surface)]/90 backdrop-blur-sm',
            'border border-[var(--color-border)]',
            'rounded-[var(--radius-md)]',
            'text-xs font-mono text-[var(--color-text-secondary)]'
          )}
        >
          ({hoveredPixel.x}, {hoveredPixel.y})
        </div>
      )}

      {/* Instructions */}
      {!selectedPixel && (
        <div
          className={cn(
            'absolute bottom-4 left-4',
            'px-3 py-2',
            'bg-[var(--color-surface)]/80 backdrop-blur-sm',
            'border border-[var(--color-border)]',
            'rounded-[var(--radius-md)]',
            'text-xs text-[var(--color-text-muted)]'
          )}
        >
          <span className="text-[var(--color-text-secondary)]">Controls:</span>{' '}
          Scroll to zoom | Drag to pan | Click to select
        </div>
      )}
    </div>
  );
}
