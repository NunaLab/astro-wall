"use client";

import { useState } from "react";
import type { Pixel } from "@/types";

interface PixelPanelProps {
  selectedPixel: { x: number; y: number } | null;
  pixelData: Pixel | null;
  walletConnected: boolean;
  walletAddress: string | null;
  onBuy: (x: number, y: number) => void;
  onChangeColor: (x: number, y: number, color: number) => void;
  onClose: () => void;
}

// Colores predefinidos para selección rápida
const PRESET_COLORS = [
  "#FF0000", "#FF8000", "#FFFF00", "#80FF00",
  "#00FF00", "#00FF80", "#00FFFF", "#0080FF",
  "#0000FF", "#8000FF", "#FF00FF", "#FF0080",
  "#FFFFFF", "#C0C0C0", "#808080", "#000000",
];

export function PixelPanel({
  selectedPixel,
  pixelData,
  walletConnected,
  walletAddress,
  onBuy,
  onChangeColor,
  onClose,
}: PixelPanelProps) {
  const [customColor, setCustomColor] = useState("#FF0000");

  if (!selectedPixel) {
    return (
      <div className="w-80 bg-[#0f0f1a] border-l border-white/10 p-6 flex flex-col items-center justify-center text-center">
        <div className="w-16 h-16 bg-white/5 rounded-full flex items-center justify-center mb-4">
          <span className="text-3xl">🎯</span>
        </div>
        <h3 className="text-white font-medium mb-2">Selecciona un Pixel</h3>
        <p className="text-gray-500 text-sm">
          Haz clic en cualquier pixel del canvas para ver su información
        </p>
      </div>
    );
  }

  const isOwner = pixelData?.owner === walletAddress;
  const isAvailable = !pixelData?.owner;

  // Calcular precio (zona premium si está cerca del centro)
  const getPrice = (x: number, y: number): number => {
    const centerX = 100;
    const centerY = 100;
    const dx = Math.abs(x - centerX);
    const dy = Math.abs(y - centerY);
    const distance = dx + dy;
    const maxDistance = 200;
    const relativeDistance = (distance * 100) / maxDistance;

    if (relativeDistance < 20) return 3; // Premium
    if (relativeDistance < 50) return 1.5; // Media
    return 0.5; // Exterior
  };

  const price = getPrice(selectedPixel.x, selectedPixel.y);

  const handleColorSelect = (color: string) => {
    if (!isOwner) return;
    const colorNumber = parseInt(color.replace("#", ""), 16);
    onChangeColor(selectedPixel.x, selectedPixel.y, colorNumber);
  };

  return (
    <div className="w-80 bg-[#0f0f1a] border-l border-white/10 flex flex-col">
      {/* Header del panel */}
      <div className="p-4 border-b border-white/10 flex items-center justify-between">
        <div>
          <h3 className="text-white font-medium">Pixel ({selectedPixel.x}, {selectedPixel.y})</h3>
          <p className="text-gray-500 text-xs">
            {isAvailable ? "Disponible" : isOwner ? "Tu pixel" : "Ocupado"}
          </p>
        </div>
        <button
          onClick={onClose}
          className="text-gray-500 hover:text-white transition"
        >
          ✕
        </button>
      </div>

      {/* Preview del pixel */}
      <div className="p-6 flex justify-center">
        <div
          className="w-32 h-32 rounded-lg border-4 border-white/20"
          style={{
            backgroundColor: pixelData
              ? `#${pixelData.color.toString(16).padStart(6, "0")}`
              : "#f0f0f0",
          }}
        />
      </div>

      {/* Información */}
      <div className="px-6 pb-4 space-y-3 text-sm">
        <div className="flex justify-between">
          <span className="text-gray-500">Estado</span>
          <span className={isAvailable ? "text-green-400" : isOwner ? "text-purple-400" : "text-yellow-400"}>
            {isAvailable ? "Disponible" : isOwner ? "Tuyo" : "Ocupado"}
          </span>
        </div>

        {pixelData?.owner && (
          <div className="flex justify-between">
            <span className="text-gray-500">Dueño</span>
            <span className="text-white font-mono text-xs">
              {pixelData.owner.slice(0, 4)}...{pixelData.owner.slice(-4)}
            </span>
          </div>
        )}

        <div className="flex justify-between">
          <span className="text-gray-500">Precio</span>
          <span className="text-white font-medium">{price} XLM</span>
        </div>

        <div className="flex justify-between">
          <span className="text-gray-500">Zona</span>
          <span className="text-white">
            {price >= 3 ? "Premium" : price >= 1.5 ? "Media" : "Exterior"}
          </span>
        </div>
      </div>

      {/* Acciones */}
      <div className="p-6 border-t border-white/10 flex-1">
        {!walletConnected ? (
          <div className="text-center">
            <p className="text-gray-500 text-sm mb-4">
              Conecta tu wallet para interactuar con este pixel
            </p>
            <button
              disabled
              className="w-full bg-gray-600 text-gray-400 py-3 rounded-lg cursor-not-allowed"
            >
              Wallet no conectada
            </button>
          </div>
        ) : isAvailable ? (
          <button
            onClick={() => onBuy(selectedPixel.x, selectedPixel.y)}
            className="w-full bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-600 hover:to-pink-600 text-white py-3 rounded-lg font-medium transition"
          >
            Comprar por {price} XLM
          </button>
        ) : isOwner ? (
          <div className="space-y-4">
            <div>
              <label className="block text-gray-500 text-sm mb-2">Cambiar color</label>
              <div className="grid grid-cols-4 gap-2">
                {PRESET_COLORS.map((color) => (
                  <button
                    key={color}
                    onClick={() => handleColorSelect(color)}
                    className="w-full aspect-square rounded-lg border-2 border-transparent hover:border-white transition"
                    style={{ backgroundColor: color }}
                  />
                ))}
              </div>
            </div>

            <div>
              <label className="block text-gray-500 text-sm mb-2">Color personalizado</label>
              <div className="flex gap-2">
                <input
                  type="color"
                  value={customColor}
                  onChange={(e) => setCustomColor(e.target.value)}
                  className="w-12 h-10 rounded cursor-pointer bg-transparent"
                />
                <input
                  type="text"
                  value={customColor}
                  onChange={(e) => setCustomColor(e.target.value)}
                  className="flex-1 bg-white/10 text-white px-3 py-2 rounded-lg text-sm font-mono"
                />
                <button
                  onClick={() => handleColorSelect(customColor)}
                  className="bg-purple-500 hover:bg-purple-600 text-white px-4 rounded-lg transition"
                >
                  Aplicar
                </button>
              </div>
            </div>

            <p className="text-gray-500 text-xs text-center">
              Costo de cambio: 0.1 XLM (se quema)
            </p>
          </div>
        ) : (
          <div className="text-center">
            <p className="text-gray-500 text-sm mb-4">
              Este pixel pertenece a otro usuario
            </p>
            <button
              disabled
              className="w-full bg-gray-600 text-gray-400 py-3 rounded-lg cursor-not-allowed"
            >
              No disponible
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
