// =============================================================================
// Image Processing Service - Client-side image manipulation
// Converts images to pixel grid colors for the Astro Wall canvas
// =============================================================================

// =============================================================================
// Types
// =============================================================================

export interface PixelColor {
  x: number;
  y: number;
  color: number; // 0xRRGGBB format
}

export interface ProcessedImage {
  pixels: PixelColor[];
  width: number;
  height: number;
  originalWidth: number;
  originalHeight: number;
}

export interface ProcessingOptions {
  targetWidth: number;
  targetHeight: number;
  startX: number;
  startY: number;
  preserveAspectRatio?: boolean;
  transparencyThreshold?: number; // 0-255, pixels below this alpha are skipped
}

export interface CropArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

// =============================================================================
// Image Processing Service Class
// =============================================================================

class ImageProcessingServiceClass {
  /**
   * Process an image file and convert it to pixel colors
   */
  async processImage(
    file: File,
    options: ProcessingOptions
  ): Promise<ProcessedImage> {
    const {
      targetWidth,
      targetHeight,
      startX,
      startY,
      preserveAspectRatio = true,
      transparencyThreshold = 128,
    } = options;

    return new Promise((resolve, reject) => {
      const img = new Image();

      img.onload = () => {
        try {
          const result = this.convertImageToPixels(
            img,
            targetWidth,
            targetHeight,
            startX,
            startY,
            preserveAspectRatio,
            transparencyThreshold
          );
          resolve(result);
        } catch (error) {
          reject(error);
        }
      };

      img.onerror = () => {
        reject(new Error('Failed to load image'));
      };

      img.src = URL.createObjectURL(file);
    });
  }

  /**
   * Process an image with a specific crop area
   */
  async processImageWithCrop(
    file: File,
    crop: CropArea,
    options: ProcessingOptions
  ): Promise<ProcessedImage> {
    return new Promise((resolve, reject) => {
      const img = new Image();

      img.onload = () => {
        try {
          // First crop the image
          const croppedCanvas = this.cropImage(img, crop);

          // Then convert to pixels
          const result = this.convertCanvasToPixels(
            croppedCanvas,
            options.targetWidth,
            options.targetHeight,
            options.startX,
            options.startY,
            options.transparencyThreshold || 128
          );
          resolve(result);
        } catch (error) {
          reject(error);
        }
      };

      img.onerror = () => {
        reject(new Error('Failed to load image'));
      };

      img.src = URL.createObjectURL(file);
    });
  }

  /**
   * Convert an image element to pixel colors
   */
  private convertImageToPixels(
    img: HTMLImageElement,
    targetWidth: number,
    targetHeight: number,
    startX: number,
    startY: number,
    preserveAspectRatio: boolean,
    transparencyThreshold: number
  ): ProcessedImage {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context not available - browser may not support canvas');
    }

    // Calculate actual dimensions
    let actualWidth = targetWidth;
    let actualHeight = targetHeight;

    if (preserveAspectRatio) {
      const aspectRatio = img.width / img.height;
      const targetAspectRatio = targetWidth / targetHeight;

      if (aspectRatio > targetAspectRatio) {
        // Image is wider - fit to width
        actualHeight = Math.round(targetWidth / aspectRatio);
      } else {
        // Image is taller - fit to height
        actualWidth = Math.round(targetHeight * aspectRatio);
      }
    }

    canvas.width = actualWidth;
    canvas.height = actualHeight;

    // CRITICAL: Disable smoothing for pixel-perfect rendering
    ctx.imageSmoothingEnabled = false;

    // Draw resized image
    ctx.drawImage(img, 0, 0, actualWidth, actualHeight);

    return this.convertCanvasToPixels(
      canvas,
      actualWidth,
      actualHeight,
      startX,
      startY,
      transparencyThreshold
    );
  }

  /**
   * Convert a canvas to pixel colors
   */
  private convertCanvasToPixels(
    canvas: HTMLCanvasElement | OffscreenCanvas,
    width: number,
    height: number,
    startX: number,
    startY: number,
    transparencyThreshold: number
  ): ProcessedImage {
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D | null;
    if (!ctx) {
      throw new Error('Canvas 2D context not available');
    }
    const imageData = ctx.getImageData(0, 0, width, height);
    const data = imageData.data;

    const pixels: PixelColor[] = [];

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = (y * width + x) * 4;

        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        const a = data[idx + 3];

        // Skip transparent pixels
        if (a < transparencyThreshold) continue;

        // Convert to hex color (0xRRGGBB)
        const color = (r << 16) | (g << 8) | b;

        pixels.push({
          x: startX + x,
          y: startY + y,
          color,
        });
      }
    }

    return {
      pixels,
      width,
      height,
      originalWidth: canvas.width,
      originalHeight: canvas.height,
    };
  }

  /**
   * Crop an image to a specific area
   */
  private cropImage(img: HTMLImageElement, crop: CropArea): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context not available');
    }

    canvas.width = crop.width;
    canvas.height = crop.height;

    ctx.drawImage(
      img,
      crop.x, crop.y, crop.width, crop.height,
      0, 0, crop.width, crop.height
    );

    return canvas;
  }

  /**
   * Generate a preview of the processed image
   */
  async generatePreview(
    file: File,
    targetWidth: number,
    targetHeight: number
  ): Promise<string> {
    return new Promise((resolve, reject) => {
      const img = new Image();

      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Canvas 2D context not available'));
            return;
          }

          canvas.width = targetWidth;
          canvas.height = targetHeight;

          // Disable smoothing for pixel art look
          ctx.imageSmoothingEnabled = false;

          // Draw resized image
          ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

          resolve(canvas.toDataURL('image/png'));
        } catch (error) {
          reject(error);
        }
      };

      img.onerror = () => reject(new Error('Failed to generate preview'));
      img.src = URL.createObjectURL(file);
    });
  }

  /**
   * Calculate the bounding box of owned pixels
   */
  calculateOwnedArea(
    ownedPixels: Array<{ x: number; y: number }>
  ): { minX: number; minY: number; maxX: number; maxY: number; width: number; height: number } | null {
    if (ownedPixels.length === 0) return null;

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    for (const pixel of ownedPixels) {
      minX = Math.min(minX, pixel.x);
      minY = Math.min(minY, pixel.y);
      maxX = Math.max(maxX, pixel.x);
      maxY = Math.max(maxY, pixel.y);
    }

    return {
      minX,
      minY,
      maxX,
      maxY,
      width: maxX - minX + 1,
      height: maxY - minY + 1,
    };
  }

  /**
   * Find contiguous regions of owned pixels
   * Returns arrays of connected pixel coordinates
   */
  findContiguousRegions(
    ownedPixels: Array<{ x: number; y: number }>
  ): Array<Array<{ x: number; y: number }>> {
    if (ownedPixels.length === 0) return [];

    const pixelSet = new Set(ownedPixels.map(p => `${p.x},${p.y}`));
    const visited = new Set<string>();
    const regions: Array<Array<{ x: number; y: number }>> = [];

    const directions = [
      [0, 1], [0, -1], [1, 0], [-1, 0], // 4-connected
    ];

    for (const pixel of ownedPixels) {
      const key = `${pixel.x},${pixel.y}`;
      if (visited.has(key)) continue;

      // BFS to find connected region
      const region: Array<{ x: number; y: number }> = [];
      const queue = [pixel];
      visited.add(key);

      while (queue.length > 0) {
        const current = queue.shift()!;
        region.push(current);

        for (const [dx, dy] of directions) {
          const nx = current.x + dx;
          const ny = current.y + dy;
          const nkey = `${nx},${ny}`;

          if (pixelSet.has(nkey) && !visited.has(nkey)) {
            visited.add(nkey);
            queue.push({ x: nx, y: ny });
          }
        }
      }

      regions.push(region);
    }

    // Sort by size (largest first)
    regions.sort((a, b) => b.length - a.length);

    return regions;
  }

  /**
   * Validate that an image can be placed in the target area
   */
  validateImagePlacement(
    imageWidth: number,
    imageHeight: number,
    ownedPixels: Array<{ x: number; y: number }>,
    startX: number,
    startY: number
  ): { valid: boolean; message?: string; coveredPixels: number; totalPixels: number } {
    const ownedSet = new Set(ownedPixels.map(p => `${p.x},${p.y}`));

    let coveredPixels = 0;
    const totalPixels = imageWidth * imageHeight;

    for (let y = 0; y < imageHeight; y++) {
      for (let x = 0; x < imageWidth; x++) {
        const px = startX + x;
        const py = startY + y;

        if (ownedSet.has(`${px},${py}`)) {
          coveredPixels++;
        }
      }
    }

    if (coveredPixels === 0) {
      return {
        valid: false,
        message: 'Image area does not overlap with any owned pixels',
        coveredPixels,
        totalPixels,
      };
    }

    if (coveredPixels < totalPixels) {
      return {
        valid: true,
        message: `Warning: Only ${coveredPixels}/${totalPixels} pixels will be updated (you only own part of this area)`,
        coveredPixels,
        totalPixels,
      };
    }

    return {
      valid: true,
      coveredPixels,
      totalPixels,
    };
  }
}

// =============================================================================
// Export Singleton
// =============================================================================

export const imageProcessingService = new ImageProcessingServiceClass();
