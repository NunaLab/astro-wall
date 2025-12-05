"use client";

import { useState, useEffect, useCallback } from "react";
import {
  isConnected,
  isAllowed,
  requestAccess,
  getAddress,
  getNetwork,
  signTransaction,
} from "@stellar/freighter-api";
import type { WalletState } from "@/types";

export function useFreighter() {
  const [wallet, setWallet] = useState<WalletState>({
    connected: false,
    address: null,
    network: null,
  });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [freighterInstalled, setFreighterInstalled] = useState<boolean | null>(null);

  // Verificar si Freighter está instalado
  useEffect(() => {
    const checkFreighter = async () => {
      try {
        const connected = await isConnected();
        setFreighterInstalled(connected.isConnected);

        if (connected.isConnected) {
          // Verificar si ya tenemos permiso
          const allowed = await isAllowed();
          if (allowed.isAllowed) {
            await refreshWalletState();
          }
        }
      } catch {
        setFreighterInstalled(false);
      }
    };

    checkFreighter();
  }, []);

  // Actualizar estado del wallet
  const refreshWalletState = useCallback(async () => {
    try {
      const addressResult = await getAddress();
      const networkResult = await getNetwork();

      if (addressResult.address) {
        setWallet({
          connected: true,
          address: addressResult.address,
          network: networkResult.network || "TESTNET",
        });
      }
    } catch (err) {
      console.error("Error refreshing wallet state:", err);
    }
  }, []);

  // Conectar wallet
  const connect = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const connected = await isConnected();

      if (!connected.isConnected) {
        setError("Freighter no está instalado. Por favor instálalo desde freighter.app");
        setIsLoading(false);
        return false;
      }

      // Solicitar acceso
      const accessResult = await requestAccess();

      if (accessResult.error) {
        setError(accessResult.error);
        setIsLoading(false);
        return false;
      }

      await refreshWalletState();
      setIsLoading(false);
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Error al conectar";
      setError(message);
      setIsLoading(false);
      return false;
    }
  }, [refreshWalletState]);

  // Desconectar (solo local, Freighter no tiene disconnect)
  const disconnect = useCallback(() => {
    setWallet({
      connected: false,
      address: null,
      network: null,
    });
  }, []);

  // Firmar transacción
  const sign = useCallback(async (xdr: string): Promise<string | null> => {
    setIsLoading(true);
    setError(null);

    try {
      const result = await signTransaction(xdr, {
        networkPassphrase: wallet.network === "PUBLIC"
          ? "Public Global Stellar Network ; September 2015"
          : "Test SDF Network ; September 2015",
      });

      setIsLoading(false);

      if (result.signedTxXdr) {
        return result.signedTxXdr;
      }

      if (result.error) {
        setError(result.error);
      }
      return null;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Error al firmar";
      setError(message);
      setIsLoading(false);
      return null;
    }
  }, [wallet.network]);

  // Formatear dirección para mostrar
  const formatAddress = useCallback((address: string | null): string => {
    if (!address) return "";
    return `${address.slice(0, 4)}...${address.slice(-4)}`;
  }, []);

  return {
    wallet,
    isLoading,
    error,
    freighterInstalled,
    connect,
    disconnect,
    sign,
    formatAddress,
    refreshWalletState,
  };
}
