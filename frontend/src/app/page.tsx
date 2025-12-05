"use client";

import { useState, useCallback } from "react";
import { Header } from "@/components/Header";
import { PixelCanvas } from "@/components/PixelCanvas";
import { PixelPanel } from "@/components/PixelPanel";
import { useFreighter } from "@/hooks/useFreighter";
import type { Pixel } from "@/types";

// Configuración del grid
const GRID_WIDTH = 200;
const GRID_HEIGHT = 200;

export default function Home() {
  const { wallet } = useFreighter();

  // Estado de pixels (en producción vendría del contrato)
  const [pixels] = useState<Map<string, Pixel>>(() => {
    const map = new Map<string, Pixel>();
    // Agregar algunos pixels de ejemplo
    const demoPixels = [
      { x: 100, y: 100, color: 0xFF0000 },
      { x: 101, y: 100, color: 0xFF8000 },
      { x: 102, y: 100, color: 0xFFFF00 },
      { x: 100, y: 101, color: 0x00FF00 },
      { x: 101, y: 101, color: 0x00FFFF },
      { x: 102, y: 101, color: 0x0000FF },
      { x: 100, y: 102, color: 0x8000FF },
      { x: 101, y: 102, color: 0xFF00FF },
      { x: 102, y: 102, color: 0xFF0080 },
    ];

    demoPixels.forEach((p) => {
      map.set(`${p.x},${p.y}`, {
        x: p.x,
        y: p.y,
        color: p.color,
        owner: "GDEMO...ADDR", // Demo owner
        lastModified: Date.now(),
        isMerged: false,
        imageHash: null,
        linkUrl: null,
      });
    });

    return map;
  });

  // Estado de selección
  const [selectedPixel, setSelectedPixel] = useState<{ x: number; y: number } | null>(null);

  // Handlers
  const handlePixelSelect = useCallback((x: number, y: number) => {
    setSelectedPixel({ x, y });
  }, []);

  const handlePixelHover = useCallback(() => {
    // Hover tracking si se necesita
  }, []);

  const handleBuy = useCallback(async (x: number, y: number) => {
    if (!wallet.connected) {
      alert("Por favor conecta tu wallet primero");
      return;
    }

    // TODO: Llamar al contrato de Soroban
    console.log(`Comprando pixel (${x}, ${y})...`);
    alert(`Función de compra en desarrollo.\nPixel: (${x}, ${y})\nWallet: ${wallet.address}`);
  }, [wallet]);

  const handleChangeColor = useCallback(async (x: number, y: number, color: number) => {
    if (!wallet.connected) {
      alert("Por favor conecta tu wallet primero");
      return;
    }

    // TODO: Llamar al contrato de Soroban
    console.log(`Cambiando color de pixel (${x}, ${y}) a ${color.toString(16)}...`);
    alert(`Función de cambio de color en desarrollo.\nPixel: (${x}, ${y})\nColor: #${color.toString(16).padStart(6, "0")}`);
  }, [wallet]);

  const handleClosePanel = useCallback(() => {
    setSelectedPixel(null);
  }, []);

  // Obtener datos del pixel seleccionado
  const selectedPixelData = selectedPixel
    ? pixels.get(`${selectedPixel.x},${selectedPixel.y}`) || null
    : null;

  return (
    <div className="h-screen flex flex-col bg-[#0a0a0f]">
      <Header />

      <main className="flex-1 flex overflow-hidden">
        {/* Canvas principal */}
        <div className="flex-1 relative">
          <PixelCanvas
            width={GRID_WIDTH}
            height={GRID_HEIGHT}
            pixels={pixels}
            selectedPixel={selectedPixel}
            onPixelSelect={handlePixelSelect}
            onPixelHover={handlePixelHover}
          />

          {/* Instrucciones superpuestas */}
          {!selectedPixel && (
            <div className="absolute bottom-4 left-4 bg-black/60 text-white/80 px-4 py-2 rounded-lg text-sm backdrop-blur">
              <span className="text-gray-400">Controles:</span> Scroll para zoom | Arrastrar para mover | Click para seleccionar
            </div>
          )}
        </div>

        {/* Panel lateral */}
        <PixelPanel
          selectedPixel={selectedPixel}
          pixelData={selectedPixelData}
          walletConnected={wallet.connected}
          walletAddress={wallet.address}
          onBuy={handleBuy}
          onChangeColor={handleChangeColor}
          onClose={handleClosePanel}
        />
      </main>

      {/* Footer */}
      <footer className="bg-[#0f0f1a] border-t border-white/10 px-6 py-3 flex items-center justify-between text-sm">
        <div className="text-gray-500">
          Grid: {GRID_WIDTH}x{GRID_HEIGHT} | {GRID_WIDTH * GRID_HEIGHT} pixels totales
        </div>
        <div className="flex items-center gap-4 text-gray-500">
          <a href="https://stellar.org" target="_blank" rel="noopener noreferrer" className="hover:text-white transition">
            Stellar Network
          </a>
          <span>|</span>
          <a href="https://soroban.stellar.org" target="_blank" rel="noopener noreferrer" className="hover:text-white transition">
            Soroban
          </a>
          <span>|</span>
          <span>100% Descentralizado</span>
        </div>
      </footer>
    </div>
  );
}
