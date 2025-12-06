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
  ReactNode,
} from 'react';
import { pixelService } from '../services/pixel.service';
import { pixelBatchService } from '../services/pixel-batch.service';
import { pixelSyncService } from '../services/pixel-sync.service';
import type { Pixel, GridConfig, PixelPrice, SelectedPixel } from '../contracts/types';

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
  | { type: 'CLEAR_ERROR' };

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

  // Load grid configuration
  const loadGridConfig = useCallback(async () => {
    console.log('[PixelProvider] Starting to load grid config...');
    dispatch({ type: 'LOAD_CONFIG_START' });

    try {
      const config = await pixelService.getGridConfig(true);
      console.log('[PixelProvider] Grid config result:', config);

      if (config) {
        dispatch({ type: 'LOAD_CONFIG_SUCCESS', config });
        console.log('[PixelProvider] Grid config loaded successfully:', config.width, 'x', config.height);
      } else {
        console.error('[PixelProvider] Grid config is null');
        dispatch({ type: 'LOAD_CONFIG_ERROR', error: 'Failed to load grid configuration' });
      }
    } catch (error) {
      console.error('[PixelProvider] Error loading grid config:', error);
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

  // Load all pixels using batch service with IndexedDB cache (FREE & Scalable)
  const loadAllPixels = useCallback(async () => {
    // Skip if already loaded
    if (state.allPixelsLoaded && state.pixels.size > 0) {
      console.log('[PixelProvider] All pixels already loaded, skipping...');
      return;
    }

    if (!state.gridConfig) {
      console.log('[PixelProvider] No grid config yet, skipping...');
      return;
    }

    dispatch({ type: 'LOAD_PIXELS_START' });

    try {
      const { width, height } = state.gridConfig;
      console.log(`[PixelProvider] Loading pixels for ${width}x${height} grid...`);

      // First, load from IndexedDB cache (instant)
      const cachedPixels = await pixelBatchService.getCachedPixels();
      if (cachedPixels.size > 0) {
        console.log(`[PixelProvider] Loaded ${cachedPixels.size} pixels from cache`);
        dispatch({
          type: 'LOAD_PIXELS_SUCCESS',
          pixels: cachedPixels,
          source: 'cache',
          allLoaded: false, // Still need to refresh
        });
      }

      // Then fetch fresh data in background (with progress)
      const freshPixels = await pixelBatchService.loadAllPixels(
        width,
        height,
        (loaded, total) => {
          // Could dispatch progress updates here if needed
          console.log(`[PixelProvider] Progress: ${loaded}/${total}`);
        }
      );

      dispatch({
        type: 'LOAD_PIXELS_SUCCESS',
        pixels: freshPixels,
        source: 'rpc',
        allLoaded: true,
      });

      console.log(`[PixelProvider] Loaded ${freshPixels.size} total pixels`);
    } catch (error) {
      console.error('[PixelProvider] Error loading pixels:', error);
      dispatch({
        type: 'LOAD_PIXELS_ERROR',
        error: error instanceof Error ? error.message : 'Failed to load pixels',
      });
    }
  }, [state.allPixelsLoaded, state.pixels.size, state.gridConfig]);

  // Load all pixels when grid config is ready - with delay to show UI first
  useEffect(() => {
    if (state.gridConfig && !state.allPixelsLoaded && !state.loadingPixels) {
      // Delay loading to let UI render first (instant perceived load)
      const timeout = setTimeout(() => {
        loadAllPixels();
      }, 100); // Small delay to show canvas immediately
      return () => clearTimeout(timeout);
    }
  }, [state.gridConfig, state.allPixelsLoaded, state.loadingPixels, loadAllPixels]);

  // Load pixels in a range (for viewport) - used when Mercury is unavailable
  const loadPixelsInRange = useCallback(
    async (startX: number, startY: number, endX: number, endY: number) => {
      dispatch({ type: 'LOAD_PIXELS_START' });

      try {
        const pixels = await pixelService.getPixelsInRange(startX, startY, endX, endY);
        dispatch({ type: 'LOAD_PIXELS_SUCCESS', pixels, source: 'rpc' });
      } catch (error) {
        dispatch({
          type: 'LOAD_PIXELS_ERROR',
          error: error instanceof Error ? error.message : 'Failed to load pixels',
        });
      }
    },
    []
  );

  // Select a pixel and load its data - ALWAYS verify with blockchain for fresh data
  const selectPixel = useCallback(async (x: number, y: number) => {
    dispatch({ type: 'SELECT_PIXEL', x, y });

    try {
      // Always fetch fresh from blockchain when selecting
      // This ensures we see the real owner and color
      const [pixel, price] = await Promise.all([
        pixelSyncService.getPixel(x, y, { forceRefresh: true }),
        pixelService.getPixelPrice(x, y),
      ]);

      dispatch({ type: 'LOAD_SELECTED_SUCCESS', pixel, price });

      // Update local cache if pixel exists
      if (pixel) {
        dispatch({ type: 'UPDATE_PIXEL', pixel });
      }
    } catch (error) {
      dispatch({
        type: 'LOAD_SELECTED_ERROR',
        error: error instanceof Error ? error.message : 'Failed to load pixel data',
      });
    }
  }, []);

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
  const refreshSelectedPixel = useCallback(async () => {
    if (!state.selectedPixel) return;

    dispatch({ type: 'LOAD_SELECTED_START' });

    try {
      // Sync from blockchain and get fresh data
      const pixel = await pixelSyncService.syncAfterTransaction(
        state.selectedPixel.x,
        state.selectedPixel.y
      );
      const price = await pixelService.getPixelPrice(
        state.selectedPixel.x,
        state.selectedPixel.y
      );

      dispatch({ type: 'LOAD_SELECTED_SUCCESS', pixel, price });

      // Also update local cache
      if (pixel) {
        dispatch({ type: 'UPDATE_PIXEL', pixel });
      }
    } catch (error) {
      dispatch({
        type: 'LOAD_SELECTED_ERROR',
        error: error instanceof Error ? error.message : 'Failed to refresh pixel',
      });
    }
  }, [state.selectedPixel]);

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
