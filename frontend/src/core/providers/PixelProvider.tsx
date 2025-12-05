'use client';

// =============================================================================
// Pixel Provider - Global pixel state management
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
}

// =============================================================================
// Actions
// =============================================================================

type PixelAction =
  | { type: 'LOAD_CONFIG_START' }
  | { type: 'LOAD_CONFIG_SUCCESS'; config: GridConfig }
  | { type: 'LOAD_CONFIG_ERROR'; error: string }
  | { type: 'LOAD_PIXELS_START' }
  | { type: 'LOAD_PIXELS_SUCCESS'; pixels: Map<string, Pixel> }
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
      return { ...state, loadingPixels: false, pixels: mergedPixels };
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
  loadPixelsInRange: (startX: number, startY: number, endX: number, endY: number) => Promise<void>;
  selectPixel: (x: number, y: number) => Promise<void>;
  deselectPixel: () => void;
  updatePixel: (pixel: Pixel) => void;
  refreshSelectedPixel: () => Promise<void>;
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

  // Load grid config on mount
  useEffect(() => {
    loadGridConfig();
  }, []);

  // Load grid configuration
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
      dispatch({
        type: 'LOAD_CONFIG_ERROR',
        error: error instanceof Error ? error.message : 'Unknown error loading config',
      });
    }
  }, []);

  // Load pixels in a range (for viewport)
  const loadPixelsInRange = useCallback(
    async (startX: number, startY: number, endX: number, endY: number) => {
      dispatch({ type: 'LOAD_PIXELS_START' });

      try {
        const pixels = await pixelService.getPixelsInRange(startX, startY, endX, endY);
        dispatch({ type: 'LOAD_PIXELS_SUCCESS', pixels });
      } catch (error) {
        dispatch({
          type: 'LOAD_PIXELS_ERROR',
          error: error instanceof Error ? error.message : 'Failed to load pixels',
        });
      }
    },
    []
  );

  // Select a pixel and load its data
  const selectPixel = useCallback(async (x: number, y: number) => {
    dispatch({ type: 'SELECT_PIXEL', x, y });

    try {
      const [pixel, price] = await Promise.all([
        pixelService.getPixel(x, y),
        pixelService.getPixelPrice(x, y),
      ]);

      dispatch({ type: 'LOAD_SELECTED_SUCCESS', pixel, price });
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

  // Update a pixel in the cache
  const updatePixel = useCallback((pixel: Pixel) => {
    dispatch({ type: 'UPDATE_PIXEL', pixel });
  }, []);

  // Refresh the currently selected pixel
  const refreshSelectedPixel = useCallback(async () => {
    if (!state.selectedPixel) return;

    dispatch({ type: 'LOAD_SELECTED_START' });

    try {
      const [pixel, price] = await Promise.all([
        pixelService.getPixel(state.selectedPixel.x, state.selectedPixel.y),
        pixelService.getPixelPrice(state.selectedPixel.x, state.selectedPixel.y),
      ]);

      dispatch({ type: 'LOAD_SELECTED_SUCCESS', pixel, price });

      // Also update cache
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

  // Get pixel from cache
  const getPixelFromCache = useCallback(
    (x: number, y: number): Pixel | undefined => {
      return state.pixels.get(`${x},${y}`);
    },
    [state.pixels]
  );

  // Clear pixel cache
  const clearCache = useCallback(() => {
    dispatch({ type: 'CLEAR_CACHE' });
    pixelService.clearCache();
  }, []);

  // Clear error
  const clearError = useCallback(() => {
    dispatch({ type: 'CLEAR_ERROR' });
  }, []);

  const value: PixelContextValue = {
    state,
    loadGridConfig,
    loadPixelsInRange,
    selectPixel,
    deselectPixel,
    updatePixel,
    refreshSelectedPixel,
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
