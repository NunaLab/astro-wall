'use client';

// =============================================================================
// Pixel Canvas Component - Enhanced UX with smooth zoom, inertia pan
// Based on best practices from Figma, Miro, Google Maps
// =============================================================================

import {
  useRef,
  useEffect,
  useCallback,
  useState,
  WheelEvent as ReactWheelEvent,
  PointerEvent as ReactPointerEvent,
} from 'react';
import { usePixels } from '@/core/providers/PixelProvider';
import {
  PIXEL_SIZE_BASE,
  MIN_ZOOM,
  MAX_ZOOM,
  DEFAULT_PIXEL_COLOR,
  PURCHASED_DEFAULT_COLOR,
  ZONE_PREMIUM_THRESHOLD,
  ZONE_STANDARD_THRESHOLD,
  ZONE_PREMIUM_MULTIPLIER,
  ZONE_STANDARD_MULTIPLIER,
  ZONE_EXTERIOR_MULTIPLIER,
} from '@/core/config/constants';
import type { PriceZone } from '@/core/contracts/types';
import { cn } from '@/shared/utils/cn';

// =============================================================================
// Constants & Types
// =============================================================================

interface CanvasState {
  zoom: number;
  offsetX: number;
  offsetY: number;
}

interface VelocityState {
  vx: number;
  vy: number;
  lastTime: number;
  lastX: number;
  lastY: number;
}

interface PointerInfo {
  id: number;
  x: number;
  y: number;
}

// Interaction tuning
const ZOOM_SENSITIVITY_WHEEL = 0.001; // Slower zoom for mouse wheel
const ZOOM_SENSITIVITY_TRACKPAD = 0.004; // Slower for trackpad
const ZOOM_BUTTON_FACTOR = 1.25;
const DRAG_THRESHOLD = 3;
const INERTIA_FRICTION = 0.92;
const INERTIA_MIN_VELOCITY = 0.5;
const ZOOM_ANIMATION_DURATION = 200; // ms
const TAP_THRESHOLD_MS = 200; // Max time for a tap gesture
const TAP_DISTANCE_THRESHOLD = 10; // Max movement for a tap

// Zone colors - MORE VISIBLE overlays for price zones
const ZONE_COLORS: Record<PriceZone, { fill: string; border: string; label: string }> = {
  premium: {
    fill: 'rgba(255, 180, 0, 0.25)', // Gold - more visible
    border: 'rgba(255, 180, 0, 0.7)',
    label: '#FFD700',
  },
  standard: {
    fill: 'rgba(100, 149, 237, 0.18)', // Blue-silver - more visible
    border: 'rgba(100, 149, 237, 0.5)',
    label: '#6495ED',
  },
  exterior: {
    fill: 'rgba(80, 80, 80, 0.15)', // Dark gray - visible
    border: 'rgba(120, 120, 120, 0.4)',
    label: '#888888',
  },
};


// Easing function
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

// =============================================================================
// Component
// =============================================================================

export function PixelCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const animationRef = useRef<number | null>(null);
  const inertiaRef = useRef<number | null>(null);
  const isMountedRef = useRef(true); // Track mounted state to prevent memory leaks

  const {
    state: pixelState,
    selectPixel,
    setSelectionMode,
    selectArea,
    deselectArea,
  } = usePixels();

  // Canvas state
  const [canvasState, setCanvasState] = useState<CanvasState>({
    zoom: 1,
    offsetX: 0,
    offsetY: 0,
  });

  // Interaction state
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [mouseDownPos, setMouseDownPos] = useState({ x: 0, y: 0 });
  const [hasDragged, setHasDragged] = useState(false);
  const [hoveredPixel, setHoveredPixel] = useState<{ x: number; y: number } | null>(null);
  const [isSpacePressed, setIsSpacePressed] = useState(false);
  const [showZones, setShowZones] = useState(true); // Show zones by default

  // Area selection state (for marquee)
  const [areaSelecting, setAreaSelecting] = useState(false);
  const [areaStart, setAreaStart] = useState<{ x: number; y: number } | null>(null);
  const [areaEnd, setAreaEnd] = useState<{ x: number; y: number } | null>(null);

  // Velocity tracking for inertia
  const velocityRef = useRef<VelocityState>({
    vx: 0,
    vy: 0,
    lastTime: 0,
    lastX: 0,
    lastY: 0,
  });

  // Trackpad detection
  const lastWheelTimeRef = useRef(0);

  // Multi-touch / pointer tracking for pinch zoom
  const pointersRef = useRef<Map<number, PointerInfo>>(new Map());
  const initialPinchDistanceRef = useRef<number>(0);
  const initialPinchZoomRef = useRef<number>(1);
  const pinchCenterRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const touchStartTimeRef = useRef<number>(0);
  const touchStartPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const { gridConfig, pixels, selectedPixel, selectionMode, selectedArea } = pixelState;
  const { zoom, offsetX, offsetY } = canvasState;

  // Calculate pixel size based on zoom
  const pixelSize = PIXEL_SIZE_BASE * zoom;

  // =============================================================================
  // Coordinate Conversion
  // =============================================================================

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

      if (gridX < 0 || gridX >= gridConfig.width || gridY < 0 || gridY >= gridConfig.height) {
        return null;
      }

      return { x: gridX, y: gridY };
    },
    [gridConfig, offsetX, offsetY, pixelSize]
  );

  // =============================================================================
  // Zoom Calculations
  // =============================================================================

  // Calculate zoom level to fit entire grid in view
  const calculateFitZoom = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !gridConfig) return 1;

    const canvasWidth = canvas.width / (window.devicePixelRatio || 1);
    const canvasHeight = canvas.height / (window.devicePixelRatio || 1);
    const padding = 40; // Padding around grid

    const fitZoomX = (canvasWidth - padding * 2) / (gridConfig.width * PIXEL_SIZE_BASE);
    const fitZoomY = (canvasHeight - padding * 2) / (gridConfig.height * PIXEL_SIZE_BASE);

    return Math.min(fitZoomX, fitZoomY, 1); // Don't zoom in past 100%
  }, [gridConfig]);

  // =============================================================================
  // Boundary Clamping - RELAXED: Keep at least 10% of grid visible
  // =============================================================================

  const clampOffset = useCallback(
    (newOffsetX: number, newOffsetY: number, currentZoom: number): { x: number; y: number } => {
      const canvas = canvasRef.current;
      if (!canvas || !gridConfig) return { x: newOffsetX, y: newOffsetY };

      const dpr = window.devicePixelRatio || 1;
      const canvasWidth = canvas.width / dpr;
      const canvasHeight = canvas.height / dpr;

      const currentPixelSize = PIXEL_SIZE_BASE * currentZoom;
      const gridWidth = gridConfig.width * currentPixelSize;
      const gridHeight = gridConfig.height * currentPixelSize;

      // Keep at least 10% of grid visible (minimum 50px)
      const minVisibleX = Math.max(50, gridWidth * 0.1);
      const minVisibleY = Math.max(50, gridHeight * 0.1);

      // Allow panning so grid edge can reach opposite side of canvas
      // But always keep minVisible portion on screen
      const minX = -gridWidth + minVisibleX;
      const maxX = canvasWidth - minVisibleX;
      const minY = -gridHeight + minVisibleY;
      const maxY = canvasHeight - minVisibleY;

      return {
        x: Math.max(minX, Math.min(maxX, newOffsetX)),
        y: Math.max(minY, Math.min(maxY, newOffsetY)),
      };
    },
    [gridConfig]
  );

  // =============================================================================
  // Zone Calculation
  // =============================================================================

  const getPixelZone = useCallback(
    (x: number, y: number): PriceZone => {
      if (!gridConfig) return 'exterior';

      const centerX = gridConfig.width / 2;
      const centerY = gridConfig.height / 2;

      // Normalized distance from center (0 = center, 1 = corner)
      const dx = Math.abs(x - centerX) / centerX;
      const dy = Math.abs(y - centerY) / centerY;
      const distance = Math.max(dx, dy); // Use max for rectangular zones

      if (distance <= ZONE_PREMIUM_THRESHOLD) return 'premium';
      if (distance <= ZONE_STANDARD_THRESHOLD) return 'standard';
      return 'exterior';
    },
    [gridConfig]
  );

  // Calculate zone boundaries for overlay drawing
  const getZoneBounds = useCallback(() => {
    if (!gridConfig) return null;

    const { width, height } = gridConfig;
    const centerX = width / 2;
    const centerY = height / 2;

    // Premium zone bounds
    const premiumHalfW = Math.floor(centerX * ZONE_PREMIUM_THRESHOLD);
    const premiumHalfH = Math.floor(centerY * ZONE_PREMIUM_THRESHOLD);
    const premium = {
      x1: Math.floor(centerX - premiumHalfW),
      y1: Math.floor(centerY - premiumHalfH),
      x2: Math.ceil(centerX + premiumHalfW),
      y2: Math.ceil(centerY + premiumHalfH),
    };

    // Standard zone bounds
    const standardHalfW = Math.floor(centerX * ZONE_STANDARD_THRESHOLD);
    const standardHalfH = Math.floor(centerY * ZONE_STANDARD_THRESHOLD);
    const standard = {
      x1: Math.floor(centerX - standardHalfW),
      y1: Math.floor(centerY - standardHalfH),
      x2: Math.ceil(centerX + standardHalfW),
      y2: Math.ceil(centerY + standardHalfH),
    };

    return { premium, standard };
  }, [gridConfig]);

  // =============================================================================
  // Drawing
  // =============================================================================

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || !gridConfig) return;

    // CRITICAL for pixel art: Disable smoothing
    ctx.imageSmoothingEnabled = false;

    // Clear canvas
    ctx.fillStyle = '#0F0F0F';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Calculate visible viewport
    const startX = Math.max(0, Math.floor(-offsetX / pixelSize));
    const startY = Math.max(0, Math.floor(-offsetY / pixelSize));
    const endX = Math.min(gridConfig.width - 1, Math.ceil((canvas.width - offsetX) / pixelSize));
    const endY = Math.min(gridConfig.height - 1, Math.ceil((canvas.height - offsetY) / pixelSize));

    // Draw pixels
    for (let y = startY; y <= endY; y++) {
      for (let x = startX; x <= endX; x++) {
        const pixel = pixels.get(`${x},${y}`);

        // Determine color based on ownership and custom color
        let color: number;
        if (pixel) {
          // Pixel is purchased (has owner)
          // If color is 0 (black/unset) or very dark, use PURCHASED_DEFAULT_COLOR to make it visible
          color = (pixel.color === 0 || pixel.color < 0x101010)
            ? PURCHASED_DEFAULT_COLOR
            : pixel.color;
        } else {
          // Pixel is not purchased
          color = DEFAULT_PIXEL_COLOR;
        }

        const screenX = Math.floor(x * pixelSize + offsetX);
        const screenY = Math.floor(y * pixelSize + offsetY);
        const size = Math.ceil(pixelSize);

        ctx.fillStyle = `#${color.toString(16).padStart(6, '0')}`;
        ctx.fillRect(screenX, screenY, size, size);
      }
    }

    // Draw grid lines at higher zoom
    if (zoom >= 3) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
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

    // Draw zone overlays
    if (showZones) {
      const zoneBounds = getZoneBounds();
      if (zoneBounds) {
        // Draw exterior zone (whole grid)
        const gridScreenX = Math.floor(offsetX);
        const gridScreenY = Math.floor(offsetY);
        const gridScreenW = gridConfig.width * pixelSize;
        const gridScreenH = gridConfig.height * pixelSize;

        ctx.fillStyle = ZONE_COLORS.exterior.fill;
        ctx.fillRect(gridScreenX, gridScreenY, gridScreenW, gridScreenH);

        // Draw standard zone (covers premium too, then premium overwrites)
        const stdX = Math.floor(zoneBounds.standard.x1 * pixelSize + offsetX);
        const stdY = Math.floor(zoneBounds.standard.y1 * pixelSize + offsetY);
        const stdW = (zoneBounds.standard.x2 - zoneBounds.standard.x1) * pixelSize;
        const stdH = (zoneBounds.standard.y2 - zoneBounds.standard.y1) * pixelSize;

        ctx.fillStyle = ZONE_COLORS.standard.fill;
        ctx.fillRect(stdX, stdY, stdW, stdH);
        ctx.strokeStyle = ZONE_COLORS.standard.border;
        ctx.lineWidth = 2;
        ctx.strokeRect(stdX, stdY, stdW, stdH);

        // Draw premium zone (innermost)
        const premX = Math.floor(zoneBounds.premium.x1 * pixelSize + offsetX);
        const premY = Math.floor(zoneBounds.premium.y1 * pixelSize + offsetY);
        const premW = (zoneBounds.premium.x2 - zoneBounds.premium.x1) * pixelSize;
        const premH = (zoneBounds.premium.y2 - zoneBounds.premium.y1) * pixelSize;

        ctx.fillStyle = ZONE_COLORS.premium.fill;
        ctx.fillRect(premX, premY, premW, premH);
        ctx.strokeStyle = ZONE_COLORS.premium.border;
        ctx.lineWidth = 2;
        ctx.strokeRect(premX, premY, premW, premH);
      }
    }

    // Hover highlight
    if (hoveredPixel && !isDragging) {
      const hx = Math.floor(hoveredPixel.x * pixelSize + offsetX);
      const hy = Math.floor(hoveredPixel.y * pixelSize + offsetY);
      const hs = Math.ceil(pixelSize);

      ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
      ctx.fillRect(hx, hy, hs, hs);

      // Border
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
      ctx.lineWidth = 1;
      ctx.strokeRect(hx + 0.5, hy + 0.5, hs - 1, hs - 1);
    }

    // Selected pixel - animated border (single mode)
    if (selectedPixel && selectionMode === 'single') {
      const sx = Math.floor(selectedPixel.x * pixelSize + offsetX);
      const sy = Math.floor(selectedPixel.y * pixelSize + offsetY);
      const ss = Math.ceil(pixelSize);

      // Glow effect
      ctx.shadowColor = '#22C55E';
      ctx.shadowBlur = 8;
      ctx.strokeStyle = '#22C55E';
      ctx.lineWidth = 2;
      ctx.strokeRect(sx, sy, ss, ss);
      ctx.shadowBlur = 0;

      // Inner highlight
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.lineWidth = 1;
      ctx.strokeRect(sx + 2, sy + 2, ss - 4, ss - 4);
    }

    // Selected area - permanent selection (area mode)
    if (selectedArea && selectionMode === 'area') {
      const minX = Math.min(selectedArea.startX, selectedArea.endX);
      const minY = Math.min(selectedArea.startY, selectedArea.endY);
      const maxX = Math.max(selectedArea.startX, selectedArea.endX);
      const maxY = Math.max(selectedArea.startY, selectedArea.endY);

      const areaScreenX = Math.floor(minX * pixelSize + offsetX);
      const areaScreenY = Math.floor(minY * pixelSize + offsetY);
      const areaWidth = (maxX - minX + 1) * pixelSize;
      const areaHeight = (maxY - minY + 1) * pixelSize;

      // Fill with semi-transparent green
      ctx.fillStyle = 'rgba(34, 197, 94, 0.2)';
      ctx.fillRect(areaScreenX, areaScreenY, areaWidth, areaHeight);

      // Glow border
      ctx.shadowColor = '#22C55E';
      ctx.shadowBlur = 10;
      ctx.strokeStyle = '#22C55E';
      ctx.lineWidth = 2;
      ctx.strokeRect(areaScreenX, areaScreenY, areaWidth, areaHeight);
      ctx.shadowBlur = 0;

      // Dashed inner border
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.lineWidth = 1;
      ctx.strokeRect(areaScreenX + 3, areaScreenY + 3, areaWidth - 6, areaHeight - 6);
      ctx.setLineDash([]);
    }

    // Marquee selection in progress (while dragging)
    if (areaSelecting && areaStart && areaEnd) {
      const minX = Math.min(areaStart.x, areaEnd.x);
      const minY = Math.min(areaStart.y, areaEnd.y);
      const maxX = Math.max(areaStart.x, areaEnd.x);
      const maxY = Math.max(areaStart.y, areaEnd.y);

      const marqueeX = Math.floor(minX * pixelSize + offsetX);
      const marqueeY = Math.floor(minY * pixelSize + offsetY);
      const marqueeW = (maxX - minX + 1) * pixelSize;
      const marqueeH = (maxY - minY + 1) * pixelSize;

      // Semi-transparent blue fill
      ctx.fillStyle = 'rgba(88, 101, 242, 0.25)';
      ctx.fillRect(marqueeX, marqueeY, marqueeW, marqueeH);

      // Blue border with animation effect
      ctx.strokeStyle = '#5865F2';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 4]);
      ctx.strokeRect(marqueeX, marqueeY, marqueeW, marqueeH);
      ctx.setLineDash([]);

      // Size indicator
      const pixelCount = (maxX - minX + 1) * (maxY - minY + 1);
      if (zoom >= 2) {
        ctx.font = 'bold 12px Inter, sans-serif';
        ctx.fillStyle = '#FFFFFF';
        ctx.textAlign = 'center';
        ctx.shadowColor = '#000000';
        ctx.shadowBlur = 4;
        ctx.fillText(
          `${maxX - minX + 1} × ${maxY - minY + 1} (${pixelCount}px)`,
          marqueeX + marqueeW / 2,
          marqueeY + marqueeH / 2
        );
        ctx.shadowBlur = 0;
      }
    }
  }, [gridConfig, pixels, selectedPixel, selectedArea, selectionMode, hoveredPixel, zoom, offsetX, offsetY, pixelSize, isDragging, showZones, getZoneBounds, areaSelecting, areaStart, areaEnd]);

  // =============================================================================
  // Resize Handling
  // =============================================================================

  const resizeCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const rect = container.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;

    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    canvas.style.width = `${rect.width}px`;
    canvas.style.height = `${rect.height}px`;

    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.scale(dpr, dpr);
    }

    draw();
  }, [draw]);

  useEffect(() => {
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);
    return () => window.removeEventListener('resize', resizeCanvas);
  }, [resizeCanvas]);

  // Optimized draw effect - uses requestAnimationFrame to prevent excessive redraws
  useEffect(() => {
    const animationFrame = requestAnimationFrame(() => {
      draw();
    });
    return () => cancelAnimationFrame(animationFrame);
  }, [draw]);

  // =============================================================================
  // Pixel Loading
  // =============================================================================

  // DISABLED: This was causing thousands of RPC calls per viewport change
  // Now we rely on Redis cache loaded by loadAllPixels() in PixelProvider
  // Pixels are loaded from /api/pixels (Redis) on page load
  // Individual pixels are fetched fresh from blockchain when selected
  //
  // useEffect(() => {
  //   if (!gridConfig) return;
  //   const canvas = canvasRef.current;
  //   if (!canvas || canvas.width === 0) return;
  //   const startX = Math.max(0, Math.floor(-offsetX / pixelSize));
  //   const startY = Math.max(0, Math.floor(-offsetY / pixelSize));
  //   const endX = Math.min(gridConfig.width - 1, Math.ceil((canvas.width - offsetX) / pixelSize));
  //   const endY = Math.min(gridConfig.height - 1, Math.ceil((canvas.height - offsetY) / pixelSize));
  //   loadPixelsInRange(startX, startY, endX, endY);
  // }, [gridConfig, zoom, offsetX, offsetY, pixelSize, loadPixelsInRange]);

  // =============================================================================
  // Initialize with Fit view on Mount
  // =============================================================================

  useEffect(() => {
    if (!gridConfig) return;

    const canvas = canvasRef.current;
    if (!canvas || canvas.width === 0) return;

    const dpr = window.devicePixelRatio || 1;
    const canvasWidth = canvas.width / dpr;
    const canvasHeight = canvas.height / dpr;
    const padding = 40;

    // Calculate fit zoom
    const fitZoomX = (canvasWidth - padding * 2) / (gridConfig.width * PIXEL_SIZE_BASE);
    const fitZoomY = (canvasHeight - padding * 2) / (gridConfig.height * PIXEL_SIZE_BASE);
    const fitZoom = Math.min(fitZoomX, fitZoomY, 1);

    // Calculate centered offset
    const newPixelSize = PIXEL_SIZE_BASE * fitZoom;
    const gridWidth = gridConfig.width * newPixelSize;
    const gridHeight = gridConfig.height * newPixelSize;
    const centerX = (canvasWidth - gridWidth) / 2;
    const centerY = (canvasHeight - gridHeight) / 2;

    setCanvasState({
      zoom: fitZoom,
      offsetX: centerX,
      offsetY: centerY,
    });
  }, [gridConfig]);

  // =============================================================================
  // Keyboard Events (Space for pan mode)
  // =============================================================================

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        setIsSpacePressed(true);
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setIsSpacePressed(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  // =============================================================================
  // Inertia Animation
  // =============================================================================

  const startInertia = useCallback(() => {
    const vel = velocityRef.current;

    if (Math.abs(vel.vx) < INERTIA_MIN_VELOCITY && Math.abs(vel.vy) < INERTIA_MIN_VELOCITY) {
      return;
    }

    const animate = () => {
      // Prevent memory leak: don't update state if unmounted
      if (!isMountedRef.current) {
        inertiaRef.current = null;
        return;
      }

      vel.vx *= INERTIA_FRICTION;
      vel.vy *= INERTIA_FRICTION;

      if (Math.abs(vel.vx) < INERTIA_MIN_VELOCITY && Math.abs(vel.vy) < INERTIA_MIN_VELOCITY) {
        vel.vx = 0;
        vel.vy = 0;
        inertiaRef.current = null;
        return;
      }

      setCanvasState((prev) => {
        const newOffsetX = prev.offsetX + vel.vx;
        const newOffsetY = prev.offsetY + vel.vy;
        const clamped = clampOffset(newOffsetX, newOffsetY, prev.zoom);

        // Stop inertia if hitting boundary
        if (clamped.x !== newOffsetX) vel.vx = 0;
        if (clamped.y !== newOffsetY) vel.vy = 0;

        return { ...prev, offsetX: clamped.x, offsetY: clamped.y };
      });

      inertiaRef.current = requestAnimationFrame(animate);
    };

    inertiaRef.current = requestAnimationFrame(animate);
  }, [clampOffset]);

  const stopInertia = useCallback(() => {
    if (inertiaRef.current) {
      cancelAnimationFrame(inertiaRef.current);
      inertiaRef.current = null;
    }
    velocityRef.current.vx = 0;
    velocityRef.current.vy = 0;
  }, []);

  // =============================================================================
  // Mouse Leave Handler (used with Pointer Events)
  // =============================================================================

  const handleMouseLeave = useCallback(() => {
    if (isDragging && hasDragged) {
      startInertia();
    }
    setIsDragging(false);
    setHasDragged(false);
    setHoveredPixel(null);
  }, [isDragging, hasDragged, startInertia]);

  // =============================================================================
  // Wheel/Zoom Handling
  // =============================================================================

  const handleWheel = useCallback(
    (e: ReactWheelEvent) => {
      e.preventDefault();
      stopInertia();

      const canvas = canvasRef.current;
      if (!canvas) return;

      const rect = canvas.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;

      // Detect trackpad vs mouse wheel
      const now = performance.now();
      const timeDelta = now - lastWheelTimeRef.current;
      lastWheelTimeRef.current = now;

      // Trackpad sends frequent small deltas, mouse wheel sends large infrequent deltas
      const isTrackpad = timeDelta < 50 && Math.abs(e.deltaY) < 50;
      const sensitivity = isTrackpad ? ZOOM_SENSITIVITY_TRACKPAD : ZOOM_SENSITIVITY_WHEEL;

      // Calculate zoom
      const delta = -e.deltaY * sensitivity;
      const zoomFactor = Math.exp(delta); // Exponential feels more natural
      const newZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom * zoomFactor));

      // Zoom towards cursor
      const zoomRatio = newZoom / zoom;
      const newOffsetX = mouseX - (mouseX - offsetX) * zoomRatio;
      const newOffsetY = mouseY - (mouseY - offsetY) * zoomRatio;
      const clamped = clampOffset(newOffsetX, newOffsetY, newZoom);

      setCanvasState({
        zoom: newZoom,
        offsetX: clamped.x,
        offsetY: clamped.y,
      });
    },
    [zoom, offsetX, offsetY, clampOffset, stopInertia]
  );

  // =============================================================================
  // Pointer Event Handlers (Touch + Mouse unified)
  // =============================================================================

  // Helper: Get distance between two pointers
  const getPointerDistance = useCallback((p1: PointerInfo, p2: PointerInfo): number => {
    const dx = p1.x - p2.x;
    const dy = p1.y - p2.y;
    return Math.sqrt(dx * dx + dy * dy);
  }, []);

  // Helper: Get center point between two pointers
  const getPointerCenter = useCallback((p1: PointerInfo, p2: PointerInfo): { x: number; y: number } => {
    return {
      x: (p1.x + p2.x) / 2,
      y: (p1.y + p2.y) / 2,
    };
  }, []);

  const handlePointerDown = useCallback((e: ReactPointerEvent) => {
    // Capture the pointer for tracking
    (e.target as HTMLElement).setPointerCapture(e.pointerId);

    // Track this pointer
    pointersRef.current.set(e.pointerId, { id: e.pointerId, x: e.clientX, y: e.clientY });

    // Record touch start time/position for tap detection
    touchStartTimeRef.current = performance.now();
    touchStartPosRef.current = { x: e.clientX, y: e.clientY };

    const pointerCount = pointersRef.current.size;

    if (pointerCount === 1) {
      // Single touch/click
      stopInertia();

      // Check if we're in area selection mode
      if (selectionMode === 'area') {
        // Clear previous area selection if exists (start fresh)
        if (selectedArea) {
          deselectArea();
        }
        // Start new area selection
        const gridPos = screenToGrid(e.clientX, e.clientY);
        if (gridPos) {
          setAreaSelecting(true);
          setAreaStart(gridPos);
          setAreaEnd(gridPos);
          setHasDragged(false);
        }
      } else {
        // Normal pan/tap mode
        setIsDragging(true);
        setHasDragged(false);
        setMouseDownPos({ x: e.clientX, y: e.clientY });
        setDragStart({ x: e.clientX - offsetX, y: e.clientY - offsetY });

        velocityRef.current = {
          vx: 0,
          vy: 0,
          lastTime: performance.now(),
          lastX: e.clientX,
          lastY: e.clientY,
        };
      }
    } else if (pointerCount === 2) {
      // Two pointers - start pinch zoom (cancel area selection if active)
      setAreaSelecting(false);
      setAreaStart(null);
      setAreaEnd(null);

      const pointers = Array.from(pointersRef.current.values());
      const distance = getPointerDistance(pointers[0], pointers[1]);
      const center = getPointerCenter(pointers[0], pointers[1]);

      initialPinchDistanceRef.current = distance;
      initialPinchZoomRef.current = zoom;
      pinchCenterRef.current = center;

      // Stop dragging when pinching
      setIsDragging(false);
      setHasDragged(true); // Prevent tap on release
    }
  }, [offsetX, offsetY, zoom, stopInertia, getPointerDistance, getPointerCenter, selectionMode, screenToGrid, selectedArea, deselectArea]);

  const handlePointerMove = useCallback((e: ReactPointerEvent) => {
    // Update this pointer's position
    if (pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, { id: e.pointerId, x: e.clientX, y: e.clientY });
    }

    const pointerCount = pointersRef.current.size;

    if (pointerCount === 2) {
      // Pinch zoom
      const pointers = Array.from(pointersRef.current.values());
      const currentDistance = getPointerDistance(pointers[0], pointers[1]);
      const currentCenter = getPointerCenter(pointers[0], pointers[1]);

      if (initialPinchDistanceRef.current > 0) {
        const scale = currentDistance / initialPinchDistanceRef.current;
        const newZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, initialPinchZoomRef.current * scale));

        // Get canvas-relative center for zoom
        const canvas = canvasRef.current;
        if (canvas) {
          const rect = canvas.getBoundingClientRect();
          const centerX = pinchCenterRef.current.x - rect.left;
          const centerY = pinchCenterRef.current.y - rect.top;

          // Zoom towards initial pinch center
          const zoomRatio = newZoom / zoom;
          const newOffsetX = centerX - (centerX - offsetX) * zoomRatio;
          const newOffsetY = centerY - (centerY - offsetY) * zoomRatio;

          // Also pan to follow fingers
          const panX = currentCenter.x - pinchCenterRef.current.x;
          const panY = currentCenter.y - pinchCenterRef.current.y;

          const clamped = clampOffset(newOffsetX + panX, newOffsetY + panY, newZoom);

          setCanvasState({
            zoom: newZoom,
            offsetX: clamped.x,
            offsetY: clamped.y,
          });

          // Update pinch center for continuous panning
          pinchCenterRef.current = currentCenter;
        }
      }
    } else if (pointerCount === 1 && areaSelecting) {
      // Area selection mode - update end point
      const gridPos = screenToGrid(e.clientX, e.clientY);
      if (gridPos) {
        setAreaEnd(gridPos);
        setHoveredPixel(gridPos);

        const dx = Math.abs(e.clientX - touchStartPosRef.current.x);
        const dy = Math.abs(e.clientY - touchStartPosRef.current.y);
        if (dx > DRAG_THRESHOLD || dy > DRAG_THRESHOLD) {
          setHasDragged(true);
        }
      }
    } else if (pointerCount === 1 && isDragging) {
      // Single touch pan - use existing mouse move logic
      const gridPos = screenToGrid(e.clientX, e.clientY);
      setHoveredPixel(gridPos);

      const dx = Math.abs(e.clientX - mouseDownPos.x);
      const dy = Math.abs(e.clientY - mouseDownPos.y);
      if (dx > DRAG_THRESHOLD || dy > DRAG_THRESHOLD) {
        setHasDragged(true);
      }

      // Track velocity
      const now = performance.now();
      const dt = (now - velocityRef.current.lastTime) / 1000;
      if (dt > 0) {
        const vx = (e.clientX - velocityRef.current.lastX) / dt / 60;
        const vy = (e.clientY - velocityRef.current.lastY) / dt / 60;
        velocityRef.current.vx = velocityRef.current.vx * 0.5 + vx * 0.5;
        velocityRef.current.vy = velocityRef.current.vy * 0.5 + vy * 0.5;
        velocityRef.current.lastTime = now;
        velocityRef.current.lastX = e.clientX;
        velocityRef.current.lastY = e.clientY;
      }

      const newOffsetX = e.clientX - dragStart.x;
      const newOffsetY = e.clientY - dragStart.y;
      const clamped = clampOffset(newOffsetX, newOffsetY, zoom);

      setCanvasState((prev) => ({
        ...prev,
        offsetX: clamped.x,
        offsetY: clamped.y,
      }));
    } else if (!isDragging && !areaSelecting && pointerCount === 0) {
      // Just hovering (mouse only)
      const gridPos = screenToGrid(e.clientX, e.clientY);
      setHoveredPixel(gridPos);
    }
  }, [isDragging, areaSelecting, dragStart, mouseDownPos, zoom, offsetX, offsetY, screenToGrid, clampOffset, getPointerDistance, getPointerCenter]);

  const handlePointerUp = useCallback((e: ReactPointerEvent) => {
    // Release pointer capture
    (e.target as HTMLElement).releasePointerCapture(e.pointerId);

    // Remove this pointer
    pointersRef.current.delete(e.pointerId);

    const pointerCount = pointersRef.current.size;

    if (pointerCount === 0) {
      // All pointers released
      const touchDuration = performance.now() - touchStartTimeRef.current;
      const dx = Math.abs(e.clientX - touchStartPosRef.current.x);
      const dy = Math.abs(e.clientY - touchStartPosRef.current.y);
      const isTap = touchDuration < TAP_THRESHOLD_MS && dx < TAP_DISTANCE_THRESHOLD && dy < TAP_DISTANCE_THRESHOLD;

      // Handle area selection completion
      if (areaSelecting && areaStart && areaEnd) {
        // Finalize area selection
        if (hasDragged) {
          // User dragged - create proper area selection
          selectArea(areaStart.x, areaStart.y, areaEnd.x, areaEnd.y);
        } else if (isTap) {
          // User just tapped - single pixel in area mode
          selectArea(areaStart.x, areaStart.y, areaStart.x, areaStart.y);
        }

        // Reset local area selection state
        setAreaSelecting(false);
        setAreaStart(null);
        setAreaEnd(null);
      } else if (isTap && !hasDragged && selectionMode === 'single') {
        // It's a tap in single mode - select pixel
        const gridPos = screenToGrid(e.clientX, e.clientY);
        if (gridPos) {
          selectPixel(gridPos.x, gridPos.y);
        }
      } else if (hasDragged && !areaSelecting) {
        startInertia();
      }

      setIsDragging(false);
      setHasDragged(false);
      initialPinchDistanceRef.current = 0;
    } else if (pointerCount === 1) {
      // One pointer remaining after pinch - restart single touch mode
      // Cancel any area selection in progress
      setAreaSelecting(false);
      setAreaStart(null);
      setAreaEnd(null);

      const remainingPointer = Array.from(pointersRef.current.values())[0];
      setDragStart({ x: remainingPointer.x - offsetX, y: remainingPointer.y - offsetY });
      initialPinchDistanceRef.current = 0;
    }
  }, [hasDragged, offsetX, offsetY, screenToGrid, selectPixel, selectArea, startInertia, areaSelecting, areaStart, areaEnd, selectionMode]);

  const handlePointerCancel = useCallback((e: ReactPointerEvent) => {
    // Clean up on cancel
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size === 0) {
      setIsDragging(false);
      setHasDragged(false);
      setAreaSelecting(false);
      setAreaStart(null);
      setAreaEnd(null);
      initialPinchDistanceRef.current = 0;
    }
  }, []);

  // =============================================================================
  // Zoom Button Handlers
  // =============================================================================

  const animateZoomTo = useCallback((targetZoom: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const startZoom = zoom;
    const startOffsetX = offsetX;
    const startOffsetY = offsetY;
    const startTime = performance.now();

    // Zoom towards center
    const centerX = canvas.width / 2;
    const centerY = canvas.height / 2;

    const animate = (currentTime: number) => {
      // Prevent memory leak: don't update state if unmounted
      if (!isMountedRef.current) {
        animationRef.current = null;
        return;
      }

      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / ZOOM_ANIMATION_DURATION, 1);
      const eased = easeOutCubic(progress);

      const currentZoom = startZoom + (targetZoom - startZoom) * eased;
      const zoomRatio = currentZoom / startZoom;
      const newOffsetX = centerX - (centerX - startOffsetX) * zoomRatio;
      const newOffsetY = centerY - (centerY - startOffsetY) * zoomRatio;
      const clamped = clampOffset(newOffsetX, newOffsetY, currentZoom);

      setCanvasState({
        zoom: currentZoom,
        offsetX: clamped.x,
        offsetY: clamped.y,
      });

      if (progress < 1) {
        animationRef.current = requestAnimationFrame(animate);
      } else {
        animationRef.current = null;
      }
    };

    if (animationRef.current) {
      cancelAnimationFrame(animationRef.current);
    }
    animationRef.current = requestAnimationFrame(animate);
  }, [zoom, offsetX, offsetY, clampOffset]);

  const handleZoomIn = useCallback(() => {
    const targetZoom = Math.min(MAX_ZOOM, zoom * ZOOM_BUTTON_FACTOR);
    animateZoomTo(targetZoom);
  }, [zoom, animateZoomTo]);

  const handleZoomOut = useCallback(() => {
    const targetZoom = Math.max(MIN_ZOOM, zoom / ZOOM_BUTTON_FACTOR);
    animateZoomTo(targetZoom);
  }, [zoom, animateZoomTo]);

  // Animate to a specific zoom level and center
  const animateToZoomAndCenter = useCallback((targetZoom: number) => {
    if (!gridConfig) return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const dpr = window.devicePixelRatio || 1;
    const canvasWidth = canvas.width / dpr;
    const canvasHeight = canvas.height / dpr;

    const newPixelSize = PIXEL_SIZE_BASE * targetZoom;
    const gridWidth = gridConfig.width * newPixelSize;
    const gridHeight = gridConfig.height * newPixelSize;

    // Center the grid
    const targetOffsetX = (canvasWidth - gridWidth) / 2;
    const targetOffsetY = (canvasHeight - gridHeight) / 2;

    const startZoom = zoom;
    const startOffsetX = offsetX;
    const startOffsetY = offsetY;
    const startTime = performance.now();

    const animate = (currentTime: number) => {
      // Prevent memory leak: don't update state if unmounted
      if (!isMountedRef.current) {
        animationRef.current = null;
        return;
      }

      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / ZOOM_ANIMATION_DURATION, 1);
      const eased = easeOutCubic(progress);

      const newZoom = startZoom + (targetZoom - startZoom) * eased;
      const newOffX = startOffsetX + (targetOffsetX - startOffsetX) * eased;
      const newOffY = startOffsetY + (targetOffsetY - startOffsetY) * eased;

      setCanvasState({
        zoom: newZoom,
        offsetX: newOffX,
        offsetY: newOffY,
      });

      if (progress < 1) {
        animationRef.current = requestAnimationFrame(animate);
      } else {
        animationRef.current = null;
      }
    };

    if (animationRef.current) {
      cancelAnimationFrame(animationRef.current);
    }
    animationRef.current = requestAnimationFrame(animate);
  }, [gridConfig, zoom, offsetX, offsetY]);

  const handleZoomFit = useCallback(() => {
    const fitZoom = calculateFitZoom();
    animateToZoomAndCenter(fitZoom);
  }, [calculateFitZoom, animateToZoomAndCenter]);

  const handleZoomReset = useCallback(() => {
    animateToZoomAndCenter(1);
  }, [animateToZoomAndCenter]);

  const handleZoom200 = useCallback(() => {
    animateToZoomAndCenter(2);
  }, [animateToZoomAndCenter]);

  const handleZoom400 = useCallback(() => {
    animateToZoomAndCenter(4);
  }, [animateToZoomAndCenter]);

  // Cleanup animations on unmount
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false; // Prevent state updates after unmount
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
        animationRef.current = null;
      }
      if (inertiaRef.current) {
        cancelAnimationFrame(inertiaRef.current);
        inertiaRef.current = null;
      }
    };
  }, []);

  // =============================================================================
  // Cursor Logic
  // =============================================================================

  const getCursor = () => {
    if (isSpacePressed) return 'grab';
    if (isDragging) return 'grabbing';
    if (areaSelecting) return 'crosshair';
    // In area mode, always show crosshair (don't show pointer on hover)
    if (selectionMode === 'area') return 'crosshair';
    // Only show pointer in single mode when hovering a pixel
    if (hoveredPixel && selectionMode === 'single') return 'pointer';
    return 'crosshair';
  };

  // Toggle selection mode handler
  const handleToggleSelectionMode = useCallback(() => {
    const newMode = selectionMode === 'single' ? 'area' : 'single';
    setSelectionMode(newMode);
    // Clear any existing selections when switching modes
    if (newMode === 'single') {
      deselectArea();
    }
  }, [selectionMode, setSelectionMode, deselectArea]);

  // =============================================================================
  // Render
  // =============================================================================

  // Show loading state while grid config is being fetched
  if (!gridConfig) {
    return (
      <div
        className="relative w-full h-full overflow-hidden flex items-center justify-center"
        style={{ backgroundColor: '#0F0F0F' }}
      >
        <div className="text-center">
          <div
            style={{
              width: '40px',
              height: '40px',
              border: '3px solid #333',
              borderTopColor: '#5865F2',
              borderRadius: '50%',
              animation: 'spin 1s linear infinite',
              margin: '0 auto 16px',
            }}
          />
          <p style={{ color: '#888', fontSize: '14px' }}>Loading grid...</p>
          <p style={{ color: '#555', fontSize: '12px', marginTop: '8px' }}>
            {pixelState.loadingConfig ? 'Fetching configuration...' : 'Initializing...'}
          </p>
          {pixelState.error && (
            <p style={{ color: '#ef4444', fontSize: '12px', marginTop: '8px' }}>
              Error: {pixelState.error}
            </p>
          )}
          <style>{`
            @keyframes spin {
              from { transform: rotate(0deg); }
              to { transform: rotate(360deg); }
            }
          `}</style>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full overflow-hidden bg-[var(--color-canvas-background)]"
      style={{ touchAction: 'none' }}
    >
      <canvas
        ref={canvasRef}
        className="absolute inset-0"
        role="img"
        aria-label={`Pixel canvas grid ${gridConfig.width} by ${gridConfig.height}. Use scroll to zoom, drag to pan, click or tap to select pixel.`}
        tabIndex={0}
        style={{
          cursor: getCursor(),
          imageRendering: 'pixelated',
          touchAction: 'none', // Prevent browser touch gestures
        }}
        // Use Pointer Events for unified mouse + touch handling
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onPointerLeave={handleMouseLeave}
        onWheel={handleWheel}
      />

      {/* Zoom Controls - Mobile-friendly with larger touch targets */}
      <div className="absolute bottom-4 right-4 sm:bottom-4 sm:right-4 flex flex-col gap-1.5 sm:gap-1.5">
        {/* Zoom +/- buttons - larger on mobile */}
        <div className="flex gap-1">
          <button
            onClick={handleZoomOut}
            aria-label="Zoom out"
            className={cn(
              'w-11 h-11 sm:w-8 sm:h-8', // Larger touch targets on mobile
              'flex items-center justify-center',
              'bg-[var(--color-surface)]/90 backdrop-blur-sm',
              'border border-[var(--color-border)]',
              'rounded-l-[var(--radius-lg)]',
              'text-lg sm:text-base text-[var(--color-text-primary)]',
              'hover:bg-[var(--color-surface-elevated)]',
              'active:scale-95',
              'transition-all duration-150'
            )}
            title="Zoom Out"
          >
            −
          </button>
          <button
            onClick={handleZoomIn}
            aria-label="Zoom in"
            className={cn(
              'w-11 h-11 sm:w-8 sm:h-8', // Larger touch targets on mobile
              'flex items-center justify-center',
              'bg-[var(--color-surface)]/90 backdrop-blur-sm',
              'border border-[var(--color-border)]',
              'rounded-r-[var(--radius-lg)]',
              'text-lg sm:text-base text-[var(--color-text-primary)]',
              'hover:bg-[var(--color-surface-elevated)]',
              'active:scale-95',
              'transition-all duration-150'
            )}
            title="Zoom In"
          >
            +
          </button>
        </div>

        {/* Current zoom display */}
        <div
          className={cn(
            'px-3 py-2 sm:px-2 sm:py-1',
            'bg-[var(--color-surface)]/90 backdrop-blur-sm',
            'border border-[var(--color-border)]',
            'rounded-[var(--radius-lg)]',
            'text-sm sm:text-xs font-mono text-center text-[var(--color-text-secondary)]'
          )}
        >
          {Math.round(zoom * 100)}%
        </div>

        {/* Zoom presets - hidden on very small screens */}
        <div className="hidden sm:flex flex-col gap-0.5">
          <button
            onClick={handleZoomFit}
            className={cn(
              'px-2 py-1.5',
              'bg-[var(--color-surface)]/90 backdrop-blur-sm',
              'border border-[var(--color-border)]',
              'rounded-[var(--radius-md)]',
              'text-xs text-[var(--color-text-secondary)]',
              'hover:bg-[var(--color-accent)] hover:text-[var(--color-text-inverse)]',
              'active:scale-95',
              'transition-all duration-150'
            )}
            title="Fit to screen - Show entire wall"
          >
            Fit
          </button>
          <button
            onClick={handleZoomReset}
            className={cn(
              'px-2 py-1.5',
              'bg-[var(--color-surface)]/90 backdrop-blur-sm',
              'border border-[var(--color-border)]',
              'rounded-[var(--radius-md)]',
              'text-xs text-[var(--color-text-secondary)]',
              zoom === 1 && 'border-[var(--color-accent)] text-[var(--color-text-primary)]',
              'hover:bg-[var(--color-accent)] hover:text-[var(--color-text-inverse)]',
              'active:scale-95',
              'transition-all duration-150'
            )}
            title="100% - 1 pixel = 1 unit"
          >
            100%
          </button>
          <button
            onClick={handleZoom200}
            className={cn(
              'px-2 py-1.5',
              'bg-[var(--color-surface)]/90 backdrop-blur-sm',
              'border border-[var(--color-border)]',
              'rounded-[var(--radius-md)]',
              'text-xs text-[var(--color-text-secondary)]',
              zoom === 2 && 'border-[var(--color-accent)] text-[var(--color-text-primary)]',
              'hover:bg-[var(--color-accent)] hover:text-[var(--color-text-inverse)]',
              'active:scale-95',
              'transition-all duration-150'
            )}
            title="200% - Double size"
          >
            200%
          </button>
          <button
            onClick={handleZoom400}
            className={cn(
              'px-2 py-1.5',
              'bg-[var(--color-surface)]/90 backdrop-blur-sm',
              'border border-[var(--color-border)]',
              'rounded-[var(--radius-md)]',
              'text-xs text-[var(--color-text-secondary)]',
              zoom === 4 && 'border-[var(--color-accent)] text-[var(--color-text-primary)]',
              'hover:bg-[var(--color-accent)] hover:text-[var(--color-text-inverse)]',
              'active:scale-95',
              'transition-all duration-150'
            )}
            title="400% - Pixel detail view"
          >
            400%
          </button>
        </div>

        {/* Selection mode toggle */}
        <button
          onClick={handleToggleSelectionMode}
          aria-label={selectionMode === 'single' ? 'Switch to area selection' : 'Switch to single pixel selection'}
          aria-pressed={selectionMode === 'area'}
          className={cn(
            'mt-2 px-3 py-2 sm:px-2 sm:py-1.5',
            'min-h-[44px] sm:min-h-0',
            'bg-[var(--color-surface)]/90 backdrop-blur-sm',
            'border border-[var(--color-border)]',
            'rounded-[var(--radius-md)]',
            'text-sm sm:text-xs text-[var(--color-text-secondary)]',
            'flex items-center gap-1.5 justify-center',
            selectionMode === 'area' && 'border-[#5865F2] text-[#5865F2] bg-[#5865F2]/10',
            'hover:bg-[var(--color-accent)] hover:text-[var(--color-text-inverse)]',
            'active:scale-95',
            'transition-all duration-150'
          )}
          title={selectionMode === 'single' ? 'Click to enable area selection mode' : 'Click to return to single pixel mode'}
        >
          {selectionMode === 'area' ? (
            <>
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 5a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM14 5a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1h-4a1 1 0 01-1-1V5zM4 15a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1H5a1 1 0 01-1-1v-4zM14 15a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1h-4a1 1 0 01-1-1v-4z" />
              </svg>
              <span>Area</span>
            </>
          ) : (
            <>
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 15l-2 5L9 9l11 4-5 2zm0 0l5 5M7.188 2.239l.777 2.897M5.136 7.965l-2.898-.777M13.95 4.05l-2.122 2.122m-5.657 5.656l-2.12 2.122" />
              </svg>
              <span>Single</span>
            </>
          )}
        </button>

        {/* Zone toggle - larger touch target on mobile */}
        <button
          onClick={() => setShowZones(!showZones)}
          aria-label={showZones ? 'Hide price zones' : 'Show price zones'}
          aria-pressed={showZones}
          className={cn(
            'px-3 py-2 sm:px-2 sm:py-1.5',
            'min-h-[44px] sm:min-h-0', // Minimum touch target on mobile
            'bg-[var(--color-surface)]/90 backdrop-blur-sm',
            'border border-[var(--color-border)]',
            'rounded-[var(--radius-md)]',
            'text-sm sm:text-xs text-[var(--color-text-secondary)]',
            showZones && 'border-[var(--color-accent)] text-[var(--color-text-primary)] bg-[var(--color-accent)]/10',
            'hover:bg-[var(--color-accent)] hover:text-[var(--color-text-inverse)]',
            'active:scale-95',
            'transition-all duration-150'
          )}
          title="Toggle price zone visualization"
        >
          Zones
        </button>
      </div>

      {/* Zone Legend - shows when zones are visible, compact on mobile */}
      {showZones && (
        <div
          className={cn(
            'absolute top-4 right-4',
            'px-2 py-1.5 sm:px-3 sm:py-2',
            'bg-[var(--color-surface)]/90 backdrop-blur-sm',
            'border border-[var(--color-border)]',
            'rounded-[var(--radius-lg)]',
            'text-[10px] sm:text-xs',
            'max-w-[140px] sm:max-w-none' // Compact on mobile
          )}
        >
          <p className="text-[var(--color-text-secondary)] font-medium mb-2">Price Zones</p>
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <div
                className="w-3 h-3 rounded-sm border"
                style={{
                  backgroundColor: ZONE_COLORS.premium.fill.replace('0.08', '0.5'),
                  borderColor: ZONE_COLORS.premium.border,
                }}
              />
              <span style={{ color: ZONE_COLORS.premium.label }}>Premium</span>
              <span className="text-[var(--color-text-muted)] ml-auto">{ZONE_PREMIUM_MULTIPLIER}x</span>
            </div>
            <div className="flex items-center gap-2">
              <div
                className="w-3 h-3 rounded-sm border"
                style={{
                  backgroundColor: ZONE_COLORS.standard.fill.replace('0.06', '0.4'),
                  borderColor: ZONE_COLORS.standard.border,
                }}
              />
              <span style={{ color: ZONE_COLORS.standard.label }}>Standard</span>
              <span className="text-[var(--color-text-muted)] ml-auto">{ZONE_STANDARD_MULTIPLIER}x</span>
            </div>
            <div className="flex items-center gap-2">
              <div
                className="w-3 h-3 rounded-sm border"
                style={{
                  backgroundColor: ZONE_COLORS.exterior.fill.replace('0.04', '0.3'),
                  borderColor: ZONE_COLORS.exterior.border,
                }}
              />
              <span style={{ color: ZONE_COLORS.exterior.label }}>Exterior</span>
              <span className="text-[var(--color-text-muted)] ml-auto">{ZONE_EXTERIOR_MULTIPLIER}x</span>
            </div>
          </div>
        </div>
      )}

      {/* Coordinates Display */}
      {hoveredPixel && (
        <div
          className={cn(
            'absolute top-4 left-4',
            'px-3 py-1.5',
            'bg-[var(--color-surface)]/90 backdrop-blur-sm',
            'border border-[var(--color-border)]',
            'rounded-[var(--radius-lg)]',
            'text-xs font-mono text-[var(--color-text-secondary)]',
            'pointer-events-none'
          )}
        >
          <span className="text-[var(--color-text-primary)]">
            ({hoveredPixel.x}, {hoveredPixel.y})
          </span>
          {showZones && (
            <span
              className="ml-2 capitalize"
              style={{ color: ZONE_COLORS[getPixelZone(hoveredPixel.x, hoveredPixel.y)].label }}
            >
              {getPixelZone(hoveredPixel.x, hoveredPixel.y)}
            </span>
          )}
        </div>
      )}

      {/* Instructions - subtle hint, different for touch vs desktop */}
      {!selectedPixel && (
        <div
          className={cn(
            'absolute bottom-4 left-4',
            'px-3 py-2',
            'bg-[var(--color-surface)]/70 backdrop-blur-sm',
            'border border-[var(--color-border)]',
            'rounded-[var(--radius-lg)]',
            'text-xs text-[var(--color-text-muted)]',
            'pointer-events-none',
            'transition-opacity duration-300',
            isDragging && 'opacity-0'
          )}
        >
          {/* Desktop instructions */}
          <span className="hidden sm:inline">
            <span className="text-[var(--color-text-secondary)]">Scroll</span> zoom
            <span className="mx-2 text-[var(--color-border)]">•</span>
            <span className="text-[var(--color-text-secondary)]">Drag</span> pan
            <span className="mx-2 text-[var(--color-border)]">•</span>
            <span className="text-[var(--color-text-secondary)]">Click</span> select
          </span>
          {/* Mobile instructions */}
          <span className="sm:hidden">
            <span className="text-[var(--color-text-secondary)]">Pinch</span> zoom
            <span className="mx-2 text-[var(--color-border)]">•</span>
            <span className="text-[var(--color-text-secondary)]">Drag</span> pan
            <span className="mx-2 text-[var(--color-border)]">•</span>
            <span className="text-[var(--color-text-secondary)]">Tap</span> select
          </span>
        </div>
      )}
    </div>
  );
}
