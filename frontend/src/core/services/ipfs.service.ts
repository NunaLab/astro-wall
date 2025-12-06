// =============================================================================
// IPFS Service - Decentralized Image Storage via Pinata
// =============================================================================

import { CID } from 'multiformats/cid';
import * as digest from 'multiformats/hashes/digest';

// =============================================================================
// Types
// =============================================================================

export interface IPFSUploadResult {
  success: boolean;
  cid?: string;
  url?: string;
  error?: string;
}

export interface IPFSConfig {
  gateway: string;
  apiEndpoint: string;
}

// =============================================================================
// Configuration
// =============================================================================

const IPFS_CONFIG: IPFSConfig = {
  gateway: process.env.NEXT_PUBLIC_PINATA_GATEWAY || 'https://gateway.pinata.cloud',
  apiEndpoint: 'https://api.pinata.cloud',
};

// =============================================================================
// IPFS Service Class
// =============================================================================

class IPFSServiceClass {
  private config: IPFSConfig;

  constructor() {
    this.config = IPFS_CONFIG;
  }

  /**
   * Upload an image file to IPFS via Pinata
   */
  async uploadImage(file: File, metadata?: Record<string, string>): Promise<IPFSUploadResult> {
    try {
      // Get JWT from our API route
      const jwtResponse = await fetch('/api/ipfs/jwt');
      if (!jwtResponse.ok) {
        // If no JWT available, use public gateway (limited)
        console.warn('No Pinata JWT available, using fallback');
        return this.uploadToPublicIPFS(file);
      }

      const { token } = await jwtResponse.json();

      // Prepare form data
      const formData = new FormData();
      formData.append('file', file);

      // Add metadata
      const pinataMetadata = JSON.stringify({
        name: file.name || 'astro-wall-image',
        keyvalues: {
          project: 'astro-wall',
          type: 'pixel-image',
          timestamp: Date.now().toString(),
          ...metadata,
        },
      });
      formData.append('pinataMetadata', pinataMetadata);

      // Pin options (CIDv0 for 32-byte hash compatibility)
      const pinataOptions = JSON.stringify({
        cidVersion: 0,
      });
      formData.append('pinataOptions', pinataOptions);

      // Upload to Pinata
      const response = await fetch(`${this.config.apiEndpoint}/pinning/pinFileToIPFS`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      });

      if (!response.ok) {
        const error = await response.text();
        throw new Error(`Pinata upload failed: ${error}`);
      }

      const result = await response.json();
      const cid = result.IpfsHash;

      return {
        success: true,
        cid,
        url: this.getImageUrl(cid),
      };
    } catch (error) {
      console.error('IPFS upload error:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to upload to IPFS',
      };
    }
  }

  /**
   * Fallback: Upload to public IPFS (web3.storage or similar)
   * For demo purposes when Pinata is not configured
   */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  private async uploadToPublicIPFS(_file: File): Promise<IPFSUploadResult> {
    // For now, return an error prompting user to configure Pinata
    // In production, you could integrate with web3.storage or nft.storage
    return {
      success: false,
      error: 'Please configure Pinata API keys in environment variables for IPFS uploads',
    };
  }

  /**
   * Get the full URL for an IPFS CID
   */
  getImageUrl(cid: string): string {
    return `${this.config.gateway}/ipfs/${cid}`;
  }

  /**
   * Convert CID string to 32-byte hash for on-chain storage
   * Works with CIDv0 (Qm...) which uses SHA-256
   */
  cidToBytes32(cidString: string): Uint8Array {
    try {
      const cid = CID.parse(cidString);

      // CIDv0 uses SHA-256 which is 32 bytes
      if (cid.version === 0) {
        return cid.multihash.digest;
      }

      // CIDv1 - extract the digest
      return cid.multihash.digest;
    } catch (error) {
      console.error('Failed to convert CID to bytes:', error);
      // Return empty bytes on error
      return new Uint8Array(32);
    }
  }

  /**
   * Convert 32-byte hash back to CID string
   * Assumes SHA-256 hash (code 0x12) with CIDv0
   */
  bytes32ToCid(bytes: Uint8Array): string | null {
    try {
      if (bytes.length !== 32) {
        console.error('Invalid bytes length for CID conversion');
        return null;
      }

      // Check if all zeros (no image)
      if (bytes.every(b => b === 0)) {
        return null;
      }

      // Create multihash with SHA-256 code (0x12) and length (0x20 = 32)
      const multihash = digest.create(0x12, bytes);

      // Create CIDv0
      const cid = CID.createV0(multihash);

      return cid.toString();
    } catch (error) {
      console.error('Failed to convert bytes to CID:', error);
      return null;
    }
  }

  /**
   * Validate that a string is a valid IPFS CID
   */
  isValidCid(cidString: string): boolean {
    try {
      CID.parse(cidString);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Preload an image from IPFS
   */
  async preloadImage(cid: string): Promise<HTMLImageElement | null> {
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';

      img.onload = () => resolve(img);
      img.onerror = () => {
        console.error(`Failed to load image from IPFS: ${cid}`);
        resolve(null);
      };

      img.src = this.getImageUrl(cid);
    });
  }
}

// =============================================================================
// Export Singleton
// =============================================================================

export const ipfsService = new IPFSServiceClass();
