'use client';

// =============================================================================
// Pixel Provider - Global pixel state management
// Now uses Mercury indexer for scalable data loading
// =============================================================================

import React, {
  createContext,
  useContext,
  useReducer,
  useCallback,
  useEffect,
  useRef,
  ReactNode,
} from 'react';
import { pixelService } from '../services/pixel.service';
import { pixelBatchService } from '../services/pixel-batch.service';
import { pixelSyncService } from '../services/pixel-sync.service';
import type {
  Pixel,
  GridConfig,
  PixelPrice,
  SelectedPixel,
  SelectionMode,
  AreaSelection,
  NormalizedArea,
  AreaPrice,
  PriceZone,
} from '../contracts/types';
import {
  ZONE_PREMIUM_THRESHOLD,
  ZONE_STANDARD_THRESHOLD,
  ZONE_PREMIUM_MULTIPLIER,
  ZONE_STANDARD_MULTIPLIER,
  ZONE_EXTERIOR_MULTIPLIER,
} from '../config/constants';
import { xlmToStroops } from '@/shared/utils/format';

// =============================================================================
// State
// =============================================================================

interface PixelState {
  gridConfig: GridConfig | null;
  pixels: Map<string, Pixel>;
  selectedPixel: SelectedPixel | null;
  selectedPixelData: Pixel | null;
  selectedPixelPrice: PixelPrice | null;
  loadingConfig: boolean;
  loadingPixels: boolean;
  loadingSelected: boolean;
  error: string | null;
  // Mercury integration
  dataSource: 'mercury' | 'rpc' | 'cache' | null;
  allPixelsLoaded: boolean;
  // Area selection
  selectionMode: SelectionMode;
  selectedArea: AreaSelection | null;
  areaPrice: AreaPrice | null;
  loadingAreaPrice: boolean;
}

// =============================================================================
// Actions
// =============================================================================

type PixelAction =
  | { type: 'LOAD_CONFIG_START' }
  | { type: 'LOAD_CONFIG_SUCCESS'; config: GridConfig }
  | { type: 'LOAD_CONFIG_ERROR'; error: string }
  | { type: 'LOAD_PIXELS_START' }
  | { type: 'LOAD_PIXELS_SUCCESS'; pixels: Map<string, Pixel>; source: 'mercury' | 'rpc' | 'cache'; allLoaded?: boolean }
  | { type: 'LOAD_PIXELS_ERROR'; error: string }
  | { type: 'SELECT_PIXEL'; x: number; y: number }
  | { type: 'LOAD_SELECTED_START' }
  | { type: 'LOAD_SELECTED_SUCCESS'; pixel: Pixel | null; price: PixelPrice | null }
  | { type: 'LOAD_SELECTED_ERROR'; error: string }
  | { type: 'DESELECT_PIXEL' }
  | { type: 'UPDATE_PIXEL'; pixel: Pixel }
  | { type: 'REMOVE_PIXEL'; x: number; y: number }
  | { type: 'CLEAR_CACHE' }
  | { type: 'CLEAR_ERROR' }
  // Area selection actions
  | { type: 'SET_SELECTION_MODE'; mode: SelectionMode }
  | { type: 'SELECT_AREA'; area: AreaSelection }
  | { type: 'DESELECT_AREA' }
  | { type: 'LOAD_AREA_PRICE_START' }
  | { type: 'LOAD_AREA_PRICE_SUCCESS'; price: AreaPrice }
  | { type: 'LOAD_AREA_PRICE_ERROR'; error: string };

// =============================================================================
// Reducer
// =============================================================================

const initialState: PixelState = {
  gridConfig: null,
  pixels: new Map(),
  selectedPixel: null,
  selectedPixelData: null,
  selectedPixelPrice: null,
  loadingConfig: false,
  loadingPixels: false,
  loadingSelected: false,
  error: null,
  dataSource: null,
  allPixelsLoaded: false,
  // Area selection
  selectionMode: 'single',
  selectedArea: null,
  areaPrice: null,
  loadingAreaPrice: false,
};

function pixelReducer(state: PixelState, action: PixelAction): PixelState {
  switch (action.type) {
    case 'LOAD_CONFIG_START':
      return { ...state, loadingConfig: true, error: null };

    case 'LOAD_CONFIG_SUCCESS':
      return { ...state, loadingConfig: false, gridConfig: action.config };

    case 'LOAD_CONFIG_ERROR':
      return { ...state, loadingConfig: false, error: action.error };

    case 'LOAD_PIXELS_START':
      return { ...state, loadingPixels: true };

    case 'LOAD_PIXELS_SUCCESS': {
      // Merge new pixels with existing (keep cache)
      const mergedPixels = new Map(state.pixels);
      action.pixels.forEach((pixel, key) => {
        mergedPixels.set(key, pixel);
      });
      return {
        ...state,
        loadingPixels: false,
        pixels: mergedPixels,
        dataSource: action.source,
        allPixelsLoaded: action.allLoaded ?? state.allPixelsLoaded,
      };
    }

    case 'LOAD_PIXELS_ERROR':
      return { ...state, loadingPixels: false, error: action.error };

    case 'SELECT_PIXEL':
      return {
        ...state,
        selectedPixel: { x: action.x, y: action.y },
        selectedPixelData: null,
        selectedPixelPrice: null,
        loadingSelected: true,
      };

    case 'LOAD_SELECTED_START':
      return { ...state, loadingSelected: true };

    case 'LOAD_SELECTED_SUCCESS':
      return {
        ...state,
        loadingSelected: false,
        selectedPixelData: action.pixel,
        selectedPixelPrice: action.price,
      };

    case 'LOAD_SELECTED_ERROR':
      return { ...state, loadingSelected: false, error: action.error };

    case 'DESELECT_PIXEL':
      return {
        ...state,
        selectedPixel: null,
        selectedPixelData: null,
        selectedPixelPrice: null,
        loadingSelected: false,
      };

    case 'UPDATE_PIXEL': {
      const updatedPixels = new Map(state.pixels);
      const key = `${action.pixel.x},${action.pixel.y}`;
      updatedPixels.set(key, action.pixel);

      // Also update selected if it's the same pixel
      let selectedPixelData = state.selectedPixelData;
      if (
        state.selectedPixel?.x === action.pixel.x &&
        state.selectedPixel?.y === action.pixel.y
      ) {
        selectedPixelData = action.pixel;
      }

      return { ...state, pixels: updatedPixels, selectedPixelData };
    }

    case 'REMOVE_PIXEL': {
      const newPixels = new Map(state.pixels);
      newPixels.delete(`${action.x},${action.y}`);
      return { ...state, pixels: newPixels };
    }

    case 'CLEAR_CACHE':
      return {
        ...state,
        pixels: new Map(),
        selectedPixelData: null,
        selectedPixelPrice: null,
      };

    case 'CLEAR_ERROR':
      return { ...state, error: null };

    // Area selection cases
    case 'SET_SELECTION_MODE':
      return {
        ...state,
        selectionMode: action.mode,
        // Clear area when switching to single mode
        selectedArea: action.mode === 'single' ? null : state.selectedArea,
        areaPrice: action.mode === 'single' ? null : state.areaPrice,
      };

    case 'SELECT_AREA':
      return {
        ...state,
        selectedArea: action.area,
        // Clear single pixel selection when selecting area
        selectedPixel: null,
        selectedPixelData: null,
        selectedPixelPrice: null,
        loadingAreaPrice: true,
      };

    case 'DESELECT_AREA':
      return {
        ...state,
        selectedArea: null,
        areaPrice: null,
        loadingAreaPrice: false,
      };

    case 'LOAD_AREA_PRICE_START':
      return { ...state, loadingAreaPrice: true };

    case 'LOAD_AREA_PRICE_SUCCESS':
      return { ...state, loadingAreaPrice: false, areaPrice: action.price };

    case 'LOAD_AREA_PRICE_ERROR':
      return { ...state, loadingAreaPrice: false, error: action.error };

    default:
      return state;
  }
}

// =============================================================================
// Context
// =============================================================================

interface PixelContextValue {
  state: PixelState;
  loadGridConfig: () => Promise<void>;
  loadAllPixels: () => Promise<void>;
  loadPixelsInRange: (startX: number, startY: number, endX: number, endY: number) => Promise<void>;
  selectPixel: (x: number, y: number) => Promise<void>;
  deselectPixel: () => void;
  updatePixel: (pixel: Pixel) => void;
  refreshSelectedPixel: () => Promise<void>;
  syncPixelAfterTransaction: (x: number, y: number) => Promise<Pixel | null>;
  syncUserPixels: (coordinates: Array<{ x: number; y: number }>) => Promise<Pixel[]>;
  getPixelFromCache: (x: number, y: number) => Pixel | undefined;
  clearCache: () => void;
  clearError: () => void;
  // Area selection
  setSelectionMode: (mode: SelectionMode) => void;
  selectArea: (startX: number, startY: number, endX: number, endY: number) => Promise<void>;
  deselectArea: () => void;
  normalizeArea: (area: AreaSelection) => NormalizedArea;
  calculateAreaPrice: (area: AreaSelection) => AreaPrice;
}

const PixelContext = createContext<PixelContextValue | null>(null);

// =============================================================================
// Provider
// =============================================================================

interface PixelProviderProps {
  children: ReactNode;
}

export function PixelProvider({ children }: PixelProviderProps) {
  const [state, dispatch] = useReducer(pixelReducer, initialState);

  // Track mounted state to prevent updates after unmount
  const isMountedRef = useRef(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Safe dispatch that checks if mounted
  const safeDispatch = useCallback((action: PixelAction) => {
    if (isMountedRef.current) {
      dispatch(action);
    }
  }, []);

  // Load grid configuration - FAST (uses fallback immediately)
  const loadGridConfig = useCallback(async () => {
    dispatch({ type: 'LOAD_CONFIG_START' });

    try {
      const config = await pixelService.getGridConfig(true);

      if (config) {
        dispatch({ type: 'LOAD_CONFIG_SUCCESS', config });
      } else {
        dispatch({ type: 'LOAD_CONFIG_ERROR', error: 'Failed to load grid configuration' });
      }
    } catch (error) {
      console.error('[PixelProvider] Failed to load grid config:', error);
      dispatch({
        type: 'LOAD_CONFIG_ERROR',
        error: error instanceof Error ? error.message : 'Unknown error loading config',
      });
    }
  }, []);

  // Load grid config on mount
  useEffect(() => {
    loadGridConfig();
  }, [loadGridConfig]);

  // Load all pixels - MANUAL ONLY (called via Sync button)
  // This is NOT called automatically to avoid blocking the UI
  const loadAllPixels = useCallback(async () => {
    if (state.allPixelsLoaded && state.pixels.size > 0) return;
    if (!state.gridConfig) return;

    safeDispatch({ type: 'LOAD_PIXELS_START' });

    try {
      const { width, height } = state.gridConfig;

      // Load from Redis API (fast, ~100ms)
      const freshPixels = await pixelBatchService.loadAllPixels(width, height);

      // Check if still mounted before updating state
      safeDispatch({
        type: 'LOAD_PIXELS_SUCCESS',
        pixels: freshPixels,
        source: 'rpc',
        allLoaded: true,
      });
    } catch (error) {
      console.error('[PixelProvider] Failed to load all pixels:', error);
      safeDispatch({
        type: 'LOAD_PIXELS_ERROR',
        error: error instanceof Error ? error.message : 'Failed to load pixels',
      });
    }
  }, [state.allPixelsLoaded, state.pixels.size, state.gridConfig, safeDispatch]);

  // Auto-load pixels AFTER UI is ready (non-blocking, low priority)
  // Uses requestIdleCallback for best performance
  useEffect(() => {
    if (!state.gridConfig || state.allPixelsLoaded || state.loadingPixels) return;

    // Load pixels in background with low priority (doesn't block UI)
    const loadInBackground = () => {
      loadAllPixels();
    };

    // Use requestIdleCallback if available, otherwise setTimeout
    if ('requestIdleCallback' in window) {
      const id = window.requestIdleCallback(loadInBackground, { timeout: 2000 });
      return () => window.cancelIdleCallback(id);
    } else {
      const timeout = setTimeout(loadInBackground, 100);
      return () => clearTimeout(timeout);
    }
  }, [state.gridConfig, state.allPixelsLoaded, state.loadingPixels, loadAllPixels]);

  // Load pixels in a range (for viewport) - used when Mercury is unavailable
  const loadPixelsInRange = useCallback(
    async (startX: number, startY: number, endX: number, endY: number) => {
      safeDispatch({ type: 'LOAD_PIXELS_START' });

      try {
        const pixels = await pixelService.getPixelsInRange(startX, startY, endX, endY);
        safeDispatch({ type: 'LOAD_PIXELS_SUCCESS', pixels, source: 'rpc' });
      } catch (error) {
        console.error(`[PixelProvider] Failed to load pixels in range (${startX},${startY})-(${endX},${endY}):`, error);
        safeDispatch({
          type: 'LOAD_PIXELS_ERROR',
          error: error instanceof Error ? error.message : 'Failed to load pixels',
        });
      }
    },
    [safeDispatch]
  );

  // Select a pixel - INSTANT feedback from cache, verify in background
  const selectPixel = useCallback(async (x: number, y: number) => {
    dispatch({ type: 'SELECT_PIXEL', x, y });

    // Calculate price INSTANTLY (synchronous - just math)
    const price = pixelService.getPixelPrice(x, y);

    // Check cache first for INSTANT feedback
    const cachedPixel = state.pixels.get(`${x},${y}`) || null;

    // Show cached data IMMEDIATELY (even if null)
    dispatch({ type: 'LOAD_SELECTED_SUCCESS', pixel: cachedPixel, price });

    // Verify with blockchain in background (non-blocking)
    // IMPORTANT: Only update if we get VALID data back, never overwrite with null
    pixelSyncService.getPixel(x, y, { forceRefresh: true })
      .then((freshPixel) => {
        if (freshPixel) {
          // Got valid fresh data - update if different from cache (use safeDispatch for async)
          if (!cachedPixel || JSON.stringify(freshPixel) !== JSON.stringify(cachedPixel)) {
            safeDispatch({ type: 'LOAD_SELECTED_SUCCESS', pixel: freshPixel, price });
            safeDispatch({ type: 'UPDATE_PIXEL', pixel: freshPixel });
          }
        }
        // If freshPixel is null but we have cached data, keep the cached data
        // This prevents overwriting valid purchased pixels with null
      })
      .catch((error) => {
        // On error, keep cached data (already displayed)
        console.warn(`[PixelProvider] Background pixel sync failed for (${x},${y}):`, error);
      });
  }, [state.pixels, safeDispatch]);

  // Deselect current pixel
  const deselectPixel = useCallback(() => {
    dispatch({ type: 'DESELECT_PIXEL' });
  }, []);

  // Update a pixel in the cache AND sync to Redis
  const updatePixel = useCallback((pixel: Pixel) => {
    dispatch({ type: 'UPDATE_PIXEL', pixel });
    // Sync to Redis in background (don't block UI)
    pixelSyncService.syncMultipleToRedis([pixel], 'transaction').catch((err) => {
      console.warn('[PixelProvider] Failed to sync pixel to Redis:', err);
    });
  }, []);

  // Refresh the currently selected pixel - fetch fresh from blockchain
  // IMPORTANT: Preserves existing data if blockchain returns null (tx not confirmed yet)
  const refreshSelectedPixel = useCallback(async () => {
    if (!state.selectedPixel) return;

    const { x, y } = state.selectedPixel;
    const existingPixel = state.selectedPixelData;
    const price = pixelService.getPixelPrice(x, y);

    try {
      // Try to fetch fresh data from blockchain
      const freshPixel = await pixelSyncService.syncAfterTransaction(x, y);

      if (freshPixel) {
        // Got fresh data - update everything
        dispatch({ type: 'LOAD_SELECTED_SUCCESS', pixel: freshPixel, price });
        dispatch({ type: 'UPDATE_PIXEL', pixel: freshPixel });
      } else if (existingPixel) {
        // Blockchain returned null but we have cached data - keep it!
        // This happens when transaction hasn't confirmed yet
        dispatch({ type: 'LOAD_SELECTED_SUCCESS', pixel: existingPixel, price });
      }
      // If both are null, we just don't update (pixel truly doesn't exist)
    } catch {
      // On error, keep existing data if available
      if (existingPixel) {
        dispatch({ type: 'LOAD_SELECTED_SUCCESS', pixel: existingPixel, price });
      }
    }
  }, [state.selectedPixel, state.selectedPixelData]);

  // Sync a pixel after a transaction (buy, setColor, etc.)
  const syncPixelAfterTransaction = useCallback(async (x: number, y: number): Promise<Pixel | null> => {
    console.log(`[PixelProvider] Syncing pixel (${x},${y}) after transaction...`);
    const pixel = await pixelSyncService.syncAfterTransaction(x, y);

    if (pixel) {
      dispatch({ type: 'UPDATE_PIXEL', pixel });
      console.log(`[PixelProvider] Pixel (${x},${y}) synced and cached`);
    }

    return pixel;
  }, []);

  // Sync multiple user-owned pixels from blockchain
  const syncUserPixels = useCallback(async (
    coordinates: Array<{ x: number; y: number }>
  ): Promise<Pixel[]> => {
    console.log(`[PixelProvider] Syncing ${coordinates.length} user pixels from blockchain...`);

    const result = await pixelSyncService.syncKnownPixels(coordinates, (synced, total) => {
      console.log(`[PixelProvider] Sync progress: ${synced}/${total}`);
    });

    // Update local state with synced pixels
    for (const pixel of result.pixels) {
      dispatch({ type: 'UPDATE_PIXEL', pixel });
    }

    console.log(`[PixelProvider] Synced ${result.pixels.length} user pixels`);
    return result.pixels;
  }, []);

  // Get pixel from cache
  const getPixelFromCache = useCallback(
    (x: number, y: number): Pixel | undefined => {
      return state.pixels.get(`${x},${y}`);
    },
    [state.pixels]
  );

  // Clear pixel cache (memory + IndexedDB)
  const clearCache = useCallback(async () => {
    dispatch({ type: 'CLEAR_CACHE' });
    pixelService.clearCache();
    await pixelBatchService.clearCache();
  }, []);

  // Clear error
  const clearError = useCallback(() => {
    dispatch({ type: 'CLEAR_ERROR' });
  }, []);

  // =============================================================================
  // Area Selection Functions
  // =============================================================================

  // Helper to get pixel zone based on position
  const getPixelZone = useCallback(
    (x: number, y: number): PriceZone => {
      if (!state.gridConfig) return 'exterior';

      const centerX = state.gridConfig.width / 2;
      const centerY = state.gridConfig.height / 2;

      const dx = Math.abs(x - centerX) / centerX;
      const dy = Math.abs(y - centerY) / centerY;
      const distance = Math.max(dx, dy);

      if (distance <= ZONE_PREMIUM_THRESHOLD) return 'premium';
      if (distance <= ZONE_STANDARD_THRESHOLD) return 'standard';
      return 'exterior';
    },
    [state.gridConfig]
  );

  // Helper to get zone multiplier
  const getZoneMultiplier = useCallback((zone: PriceZone): number => {
    switch (zone) {
      case 'premium':
        return ZONE_PREMIUM_MULTIPLIER;
      case 'standard':
        return ZONE_STANDARD_MULTIPLIER;
      case 'exterior':
        return ZONE_EXTERIOR_MULTIPLIER;
    }
  }, []);

  // Set selection mode
  const setSelectionMode = useCallback((mode: SelectionMode) => {
    dispatch({ type: 'SET_SELECTION_MODE', mode });
  }, []);

  // Normalize area bounds (ensure start <= end)
  const normalizeArea = useCallback((area: AreaSelection): NormalizedArea => {
    const minX = Math.min(area.startX, area.endX);
    const minY = Math.min(area.startY, area.endY);
    const maxX = Math.max(area.startX, area.endX);
    const maxY = Math.max(area.startY, area.endY);
    const width = maxX - minX + 1;
    const height = maxY - minY + 1;

    return {
      minX,
      minY,
      maxX,
      maxY,
      width,
      height,
      pixelCount: width * height,
    };
  }, []);

  // Calculate area price with zone breakdown
  const calculateAreaPrice = useCallback(
    (area: AreaSelection): AreaPrice => {
      if (!state.gridConfig) {
        return {
          totalPriceXLM: 0,
          totalPriceStroops: BigInt(0),
          pixelCount: 0,
          availableCount: 0,
          ownedCount: 0,
          priceBreakdown: [],
        };
      }

      const normalized = normalizeArea(area);
      const basePrice = state.gridConfig.basePriceXLM;

      const zoneCount: Record<PriceZone, { count: number; available: number }> = {
        premium: { count: 0, available: 0 },
        standard: { count: 0, available: 0 },
        exterior: { count: 0, available: 0 },
      };

      let ownedCount = 0;

      // Count pixels by zone and availability
      for (let x = normalized.minX; x <= normalized.maxX; x++) {
        for (let y = normalized.minY; y <= normalized.maxY; y++) {
          const zone = getPixelZone(x, y);
          zoneCount[zone].count++;

          const existingPixel = state.pixels.get(`${x},${y}`);
          if (existingPixel?.owner) {
            ownedCount++;
          } else {
            zoneCount[zone].available++;
          }
        }
      }

      // Calculate price breakdown
      const priceBreakdown: AreaPrice['priceBreakdown'] = [];
      let totalPriceXLM = 0;

      for (const zone of ['premium', 'standard', 'exterior'] as PriceZone[]) {
        const { available } = zoneCount[zone];
        if (available > 0) {
          const multiplier = getZoneMultiplier(zone);
          const zonePrice = available * basePrice * multiplier;
          totalPriceXLM += zonePrice;
          priceBreakdown.push({
            zone,
            count: available,
            priceXLM: zonePrice,
          });
        }
      }

      const availableCount = normalized.pixelCount - ownedCount;

      return {
        totalPriceXLM,
        totalPriceStroops: xlmToStroops(totalPriceXLM),
        pixelCount: normalized.pixelCount,
        availableCount,
        ownedCount,
        priceBreakdown,
      };
    },
    [state.gridConfig, state.pixels, normalizeArea, getPixelZone, getZoneMultiplier]
  );

  // Select an area
  const selectArea = useCallback(
    async (startX: number, startY: number, endX: number, endY: number) => {
      const area: AreaSelection = { startX, startY, endX, endY };
      dispatch({ type: 'SELECT_AREA', area });

      try {
        const price = calculateAreaPrice(area);
        dispatch({ type: 'LOAD_AREA_PRICE_SUCCESS', price });
      } catch (error) {
        dispatch({
          type: 'LOAD_AREA_PRICE_ERROR',
          error: error instanceof Error ? error.message : 'Failed to calculate area price',
        });
      }
    },
    [calculateAreaPrice]
  );

  // Deselect area
  const deselectArea = useCallback(() => {
    dispatch({ type: 'DESELECT_AREA' });
  }, []);

  const value: PixelContextValue = {
    state,
    loadGridConfig,
    loadAllPixels,
    loadPixelsInRange,
    selectPixel,
    deselectPixel,
    updatePixel,
    refreshSelectedPixel,
    syncPixelAfterTransaction,
    syncUserPixels,
    getPixelFromCache,
    clearCache,
    clearError,
    // Area selection
    setSelectionMode,
    selectArea,
    deselectArea,
    normalizeArea,
    calculateAreaPrice,
  };

  return <PixelContext.Provider value={value}>{children}</PixelContext.Provider>;
}

// =============================================================================
// Hook
// =============================================================================

export function usePixels(): PixelContextValue {
  const context = useContext(PixelContext);

  if (!context) {
    throw new Error('usePixels must be used within a PixelProvider');
  }

  return context;
}
