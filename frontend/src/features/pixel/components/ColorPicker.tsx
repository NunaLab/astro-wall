'use client';

// =============================================================================
// Color Picker Component
// =============================================================================

import { useState, useCallback } from 'react';
import { COLOR_PALETTE } from '@/core/config/constants';
import { cn } from '@/shared/utils/cn';
import { colorToHex, hexToColor } from '@/shared/utils/format';

interface ColorPickerProps {
  value: number;
  onChange: (color: number) => void;
}

export function ColorPicker({ value, onChange }: ColorPickerProps) {
  const [customHex, setCustomHex] = useState(colorToHex(value));

  // Handle preset color click
  const handlePresetClick = useCallback(
    (color: number) => {
      onChange(color);
      setCustomHex(colorToHex(color));
    },
    [onChange]
  );

  // Handle custom hex input
  const handleCustomHexChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const hex = e.target.value;
      setCustomHex(hex);

      // Validate and update if valid
      if (/^#[0-9A-Fa-f]{6}$/.test(hex)) {
        onChange(hexToColor(hex));
      }
    },
    [onChange]
  );

  // Handle color input (native picker)
  const handleColorInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const hex = e.target.value;
      setCustomHex(hex);
      onChange(hexToColor(hex));
    },
    [onChange]
  );

  return (
    <div className="space-y-4">
      {/* Label */}
      <label className="block text-sm font-medium text-[var(--color-text-primary)]">
        Select Color
      </label>

      {/* Preview */}
      <div className="flex items-center gap-4">
        <div
          className={cn(
            'w-12 h-12',
            'rounded-[var(--radius-md)]',
            'border-2 border-[var(--color-border)]',
            'shadow-[var(--shadow-sm)]'
          )}
          style={{ backgroundColor: colorToHex(value) }}
        />
        <div className="flex-1">
          <p className="text-sm font-mono text-[var(--color-text-primary)] uppercase">
            {colorToHex(value)}
          </p>
          <p className="text-xs text-[var(--color-text-muted)]">Selected color</p>
        </div>
      </div>

      {/* Preset Colors */}
      <div className="grid grid-cols-8 gap-2">
        {COLOR_PALETTE.map((color) => (
          <button
            key={color}
            onClick={() => handlePresetClick(color)}
            className={cn(
              'w-8 h-8',
              'rounded-[var(--radius-sm)]',
              'border-2',
              'transition-all duration-100',
              'hover:scale-110',
              'focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)] focus:ring-offset-2 focus:ring-offset-[var(--color-surface)]',
              value === color
                ? 'border-[var(--color-accent)] ring-2 ring-[var(--color-accent)] ring-offset-1 ring-offset-[var(--color-surface)]'
                : 'border-transparent hover:border-[var(--color-border)]'
            )}
            style={{ backgroundColor: colorToHex(color) }}
            title={colorToHex(color)}
          />
        ))}
      </div>

      {/* Custom Color Input */}
      <div className="flex items-center gap-3">
        {/* Native color picker */}
        <div className="relative">
          <input
            type="color"
            value={colorToHex(value)}
            onChange={handleColorInputChange}
            className={cn(
              'w-10 h-10',
              'rounded-[var(--radius-md)]',
              'border border-[var(--color-border)]',
              'cursor-pointer',
              'appearance-none',
              '[&::-webkit-color-swatch-wrapper]:p-0',
              '[&::-webkit-color-swatch]:rounded-[var(--radius-md)]',
              '[&::-webkit-color-swatch]:border-none'
            )}
          />
        </div>

        {/* Hex input */}
        <div className="flex-1">
          <label className="sr-only">Custom hex color</label>
          <input
            type="text"
            value={customHex}
            onChange={handleCustomHexChange}
            placeholder="#FFFFFF"
            maxLength={7}
            className={cn(
              'w-full',
              'px-3 py-2',
              'bg-[var(--color-surface-elevated)]',
              'border border-[var(--color-border)]',
              'rounded-[var(--radius-md)]',
              'text-sm font-mono uppercase',
              'text-[var(--color-text-primary)]',
              'placeholder:text-[var(--color-text-muted)]',
              'focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)] focus:border-transparent',
              'transition-all'
            )}
          />
        </div>
      </div>
    </div>
  );
}
