// =============================================================================
// Stellar Network Configuration
// =============================================================================

import { Networks } from '@stellar/stellar-sdk';

export interface NetworkConfig {
  name: string;
  networkPassphrase: string;
  rpcUrl: string;
  horizonUrl: string;
  explorerUrl: string;
  friendbotUrl?: string;
}

export const NETWORKS: Record<'testnet' | 'mainnet', NetworkConfig> = {
  testnet: {
    name: 'Testnet',
    networkPassphrase: Networks.TESTNET,
    rpcUrl: 'https://soroban-testnet.stellar.org',
    horizonUrl: 'https://horizon-testnet.stellar.org',
    explorerUrl: 'https://stellar.expert/explorer/testnet',
    friendbotUrl: 'https://friendbot.stellar.org',
  },
  mainnet: {
    name: 'Mainnet',
    networkPassphrase: Networks.PUBLIC,
    rpcUrl: 'https://soroban.stellar.org',
    horizonUrl: 'https://horizon.stellar.org',
    explorerUrl: 'https://stellar.expert/explorer/public',
  },
};

export const getNetworkConfig = (network: 'testnet' | 'mainnet'): NetworkConfig => {
  return NETWORKS[network];
};

export const getExplorerTxUrl = (network: 'testnet' | 'mainnet', txHash: string): string => {
  return `${NETWORKS[network].explorerUrl}/tx/${txHash}`;
};

export const getExplorerAccountUrl = (network: 'testnet' | 'mainnet', address: string): string => {
  return `${NETWORKS[network].explorerUrl}/account/${address}`;
};

export const getExplorerContractUrl = (network: 'testnet' | 'mainnet', contractId: string): string => {
  return `${NETWORKS[network].explorerUrl}/contract/${contractId}`;
};
