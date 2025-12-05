"use client";

import { useFreighter } from "@/hooks/useFreighter";

export function Header() {
  const {
    wallet,
    isLoading,
    error,
    freighterInstalled,
    connect,
    disconnect,
    formatAddress,
  } = useFreighter();

  return (
    <header className="bg-[#0f0f1a] border-b border-white/10 px-6 py-4">
      <div className="max-w-7xl mx-auto flex items-center justify-between">
        {/* Logo */}
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-gradient-to-br from-purple-500 to-pink-500 rounded-lg flex items-center justify-center">
            <span className="text-white font-bold text-xl">A</span>
          </div>
          <div>
            <h1 className="text-white font-bold text-xl">Astro Wall</h1>
            <p className="text-gray-500 text-xs">Lienzo Descentralizado en Stellar</p>
          </div>
        </div>

        {/* Stats del canvas */}
        <div className="hidden md:flex items-center gap-8 text-sm">
          <div className="text-center">
            <div className="text-white font-semibold">40,000</div>
            <div className="text-gray-500">Pixels Totales</div>
          </div>
          <div className="text-center">
            <div className="text-green-400 font-semibold">38,500</div>
            <div className="text-gray-500">Disponibles</div>
          </div>
          <div className="text-center">
            <div className="text-purple-400 font-semibold">0.5 XLM</div>
            <div className="text-gray-500">Precio Base</div>
          </div>
        </div>

        {/* Wallet */}
        <div className="flex items-center gap-4">
          {error && (
            <span className="text-red-400 text-sm hidden md:block">{error}</span>
          )}

          {wallet.connected ? (
            <div className="flex items-center gap-3">
              <div className="text-right hidden md:block">
                <div className="text-white text-sm font-mono">
                  {formatAddress(wallet.address)}
                </div>
                <div className="text-gray-500 text-xs">
                  {wallet.network === "PUBLIC" ? "Mainnet" : "Testnet"}
                </div>
              </div>
              <button
                onClick={disconnect}
                className="bg-red-500/20 hover:bg-red-500/30 text-red-400 px-4 py-2 rounded-lg text-sm transition"
              >
                Desconectar
              </button>
            </div>
          ) : (
            <button
              onClick={connect}
              disabled={isLoading || freighterInstalled === false}
              className="bg-purple-500 hover:bg-purple-600 disabled:bg-gray-600 disabled:cursor-not-allowed text-white px-6 py-2 rounded-lg text-sm font-medium transition flex items-center gap-2"
            >
              {isLoading ? (
                <>
                  <span className="animate-spin">⟳</span>
                  Conectando...
                </>
              ) : freighterInstalled === false ? (
                "Instalar Freighter"
              ) : (
                "Conectar Wallet"
              )}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
