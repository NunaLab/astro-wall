'use client';

// =============================================================================
// Image Upload Modal - Upload and apply images to owned pixels
// =============================================================================

import { useState, useCallback, useRef } from 'react';
import { useDropzone } from 'react-dropzone';
import ReactCrop, { type Crop, type PixelCrop, centerCrop, makeAspectCrop } from 'react-image-crop';
import 'react-image-crop/dist/ReactCrop.css';
import { Modal } from '@/shared/components/ui/Modal';
import { Button } from '@/shared/components/ui/Button';
import { Spinner } from '@/shared/components/ui/Spinner';
import { cn } from '@/shared/utils/cn';
import { ipfsService } from '@/core/services/ipfs.service';
import { imageProcessingService, type ProcessedImage, type PixelColor } from '@/core/services/image-processing.service';

// =============================================================================
// Types
// =============================================================================

interface ImageUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  ownedPixels: Array<{ x: number; y: number }>;
  onUploadComplete: (result: ImageUploadResult) => void;
}

export interface ImageUploadResult {
  success: boolean;
  ipfsCid?: string;
  imageHash?: Uint8Array;
  pixels?: PixelColor[];
  error?: string;
}

type UploadStep = 'select' | 'crop' | 'preview' | 'uploading' | 'complete';

// =============================================================================
// Component
// =============================================================================

export function ImageUploadModal({
  isOpen,
  onClose,
  ownedPixels,
  onUploadComplete,
}: ImageUploadModalProps) {
  // State
  const [step, setStep] = useState<UploadStep>('select');
  const [file, setFile] = useState<File | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [crop, setCrop] = useState<Crop>();
  const [, setCompletedCrop] = useState<PixelCrop>();
  const [processedImage, setProcessedImage] = useState<ProcessedImage | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);

  const imgRef = useRef<HTMLImageElement>(null);

  // Calculate owned area
  const ownedArea = imageProcessingService.calculateOwnedArea(ownedPixels);
  const targetWidth = ownedArea?.width || 10;
  const targetHeight = ownedArea?.height || 10;

  // Reset all state and close modal
  const handleClose = useCallback(() => {
    // Clean up object URLs before resetting
    if (imageUrl) URL.revokeObjectURL(imageUrl);
    if (previewUrl) URL.revokeObjectURL(previewUrl);

    // Reset all state
    setStep('select');
    setFile(null);
    setImageUrl(null);
    setCrop(undefined);
    setCompletedCrop(undefined);
    setProcessedImage(null);
    setPreviewUrl(null);
    setError(null);
    setUploadProgress(0);

    onClose();
  }, [imageUrl, previewUrl, onClose]);

  // ==========================================================================
  // Dropzone
  // ==========================================================================

  const onDrop = useCallback((acceptedFiles: File[]) => {
    const selectedFile = acceptedFiles[0];
    if (!selectedFile) return;

    // Validate file type
    if (!selectedFile.type.startsWith('image/')) {
      setError('Please upload an image file (PNG, JPG, GIF, WebP)');
      return;
    }

    // Validate file size (max 10MB)
    if (selectedFile.size > 10 * 1024 * 1024) {
      setError('Image must be under 10MB');
      return;
    }

    setFile(selectedFile);
    setImageUrl(URL.createObjectURL(selectedFile));
    setError(null);
    setStep('crop');
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'image/*': ['.png', '.jpg', '.jpeg', '.gif', '.webp'],
    },
    maxFiles: 1,
    multiple: false,
  });

  // ==========================================================================
  // Image Load Handler
  // ==========================================================================

  const onImageLoad = useCallback((e: React.SyntheticEvent<HTMLImageElement>) => {
    const { width, height } = e.currentTarget;

    // Create initial centered crop with aspect ratio matching owned area
    const aspectRatio = targetWidth / targetHeight;

    const initialCrop = centerCrop(
      makeAspectCrop(
        {
          unit: '%',
          width: 90,
        },
        aspectRatio,
        width,
        height
      ),
      width,
      height
    );

    setCrop(initialCrop);
  }, [targetWidth, targetHeight]);

  // ==========================================================================
  // Process Image
  // ==========================================================================

  const handleProcessImage = async () => {
    if (!file || !ownedArea) return;

    setStep('preview');
    setError(null);

    try {
      // Process image to pixels
      const processed = await imageProcessingService.processImage(file, {
        targetWidth,
        targetHeight,
        startX: ownedArea.minX,
        startY: ownedArea.minY,
        preserveAspectRatio: false,
        transparencyThreshold: 128,
      });

      setProcessedImage(processed);

      // Generate preview
      const preview = await imageProcessingService.generatePreview(
        file,
        targetWidth,
        targetHeight
      );
      setPreviewUrl(preview);

      // Validate placement
      const validation = imageProcessingService.validateImagePlacement(
        processed.width,
        processed.height,
        ownedPixels,
        ownedArea.minX,
        ownedArea.minY
      );

      if (!validation.valid) {
        setError(validation.message || 'Invalid image placement');
      } else if (validation.message) {
        // Warning message
        console.warn(validation.message);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process image');
      setStep('crop');
    }
  };

  // ==========================================================================
  // Upload to IPFS
  // ==========================================================================

  const handleUpload = async () => {
    if (!file || !processedImage || !ownedArea) return;

    setStep('uploading');
    setUploadProgress(10);
    setError(null);

    try {
      // Upload to IPFS
      setUploadProgress(30);
      const uploadResult = await ipfsService.uploadImage(file, {
        width: targetWidth.toString(),
        height: targetHeight.toString(),
        startX: ownedArea.minX.toString(),
        startY: ownedArea.minY.toString(),
      });

      if (!uploadResult.success || !uploadResult.cid) {
        throw new Error(uploadResult.error || 'Failed to upload to IPFS');
      }

      setUploadProgress(70);

      // Convert CID to bytes32 for on-chain storage
      const imageHash = ipfsService.cidToBytes32(uploadResult.cid);

      setUploadProgress(100);
      setStep('complete');

      // Return result
      onUploadComplete({
        success: true,
        ipfsCid: uploadResult.cid,
        imageHash,
        pixels: processedImage.pixels,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
      setStep('preview');
    }
  };

  // ==========================================================================
  // Render
  // ==========================================================================

  if (!isOpen) return null;

  return (
    <Modal isOpen={isOpen} onClose={handleClose}>
      <div className="w-full max-w-lg">
        <Modal.Header>
          <Modal.Title>Upload Image</Modal.Title>
          <Modal.Description>
            Add an image to your {ownedPixels.length} owned pixel{ownedPixels.length !== 1 ? 's' : ''}
            {ownedArea && ` (${targetWidth}x${targetHeight} area)`}
          </Modal.Description>
        </Modal.Header>

        <Modal.Body>
          {/* Error Display */}
          {error && (
            <div className="mb-4 p-3 rounded-[var(--radius-md)] bg-[var(--color-error)]/10 border border-[var(--color-error)]/30">
              <p className="text-sm text-[var(--color-error)]">{error}</p>
            </div>
          )}

          {/* Step 1: Select File */}
          {step === 'select' && (
            <div
              {...getRootProps()}
              className={cn(
                'border-2 border-dashed rounded-[var(--radius-lg)]',
                'p-8 text-center cursor-pointer',
                'transition-colors duration-200',
                isDragActive
                  ? 'border-[var(--color-accent)] bg-[var(--color-accent)]/10'
                  : 'border-[var(--color-border-focus)] hover:border-[var(--color-accent)] bg-[var(--color-surface-elevated)]/50'
              )}
            >
              <input {...getInputProps()} />
              <div className="space-y-3">
                <div className="w-16 h-16 mx-auto rounded-full bg-[var(--color-surface-elevated)] flex items-center justify-center">
                  <svg
                    className="w-8 h-8 text-[var(--color-text-muted)]"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1.5}
                      d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                    />
                  </svg>
                </div>
                {isDragActive ? (
                  <p className="text-[var(--color-accent)]">Drop image here...</p>
                ) : (
                  <>
                    <p className="text-[var(--color-text-primary)]">
                      Drag & drop an image, or click to select
                    </p>
                    <p className="text-sm text-[var(--color-text-muted)]">
                      PNG, JPG, GIF, WebP up to 10MB
                    </p>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Step 2: Crop */}
          {step === 'crop' && imageUrl && (
            <div className="space-y-4">
              <div className="max-h-[400px] overflow-auto rounded-[var(--radius-md)] bg-[var(--color-surface)]">
                <ReactCrop
                  crop={crop}
                  onChange={(_, percentCrop) => setCrop(percentCrop)}
                  onComplete={(c) => setCompletedCrop(c)}
                  aspect={targetWidth / targetHeight}
                  className="max-w-full"
                >
                  <img
                    ref={imgRef}
                    src={imageUrl}
                    alt="Upload preview"
                    onLoad={onImageLoad}
                    className="max-w-full"
                    style={{ maxHeight: '400px' }}
                  />
                </ReactCrop>
              </div>

              <p className="text-sm text-[var(--color-text-muted)] text-center">
                Adjust the crop area to fit your {targetWidth}x{targetHeight} pixel space
              </p>

              <div className="flex gap-3">
                <Button
                  variant="secondary"
                  onClick={() => {
                    setStep('select');
                    setFile(null);
                    setImageUrl(null);
                  }}
                  fullWidth
                >
                  Back
                </Button>
                <Button
                  variant="primary"
                  onClick={handleProcessImage}
                  fullWidth
                >
                  Continue
                </Button>
              </div>
            </div>
          )}

          {/* Step 3: Preview */}
          {step === 'preview' && previewUrl && (
            <div className="space-y-4">
              <div className="text-center">
                <p className="text-sm text-[var(--color-text-muted)] mb-3">
                  Preview ({targetWidth}x{targetHeight} pixels)
                </p>
                <div className="inline-block p-2 bg-[var(--color-surface)] rounded-[var(--radius-md)] border border-[var(--color-border)]">
                  <img
                    src={previewUrl}
                    alt="Pixel preview"
                    className="block"
                    style={{
                      width: `${targetWidth * 4}px`,
                      height: `${targetHeight * 4}px`,
                      imageRendering: 'pixelated',
                    }}
                  />
                </div>
              </div>

              {processedImage && (
                <div className="text-center text-sm text-[var(--color-text-muted)]">
                  {processedImage.pixels.length} pixels will be updated
                </div>
              )}

              <div className="flex gap-3">
                <Button
                  variant="secondary"
                  onClick={() => setStep('crop')}
                  fullWidth
                >
                  Back
                </Button>
                <Button
                  variant="primary"
                  onClick={handleUpload}
                  fullWidth
                >
                  Upload to IPFS
                </Button>
              </div>
            </div>
          )}

          {/* Step 4: Uploading */}
          {step === 'uploading' && (
            <div className="py-8 text-center space-y-4">
              <Spinner size="lg" />
              <div>
                <p className="text-[var(--color-text-primary)]">Uploading to IPFS...</p>
                <p className="text-sm text-[var(--color-text-muted)] mt-1">
                  {uploadProgress}% complete
                </p>
              </div>
              <div className="w-full h-2 bg-[var(--color-surface)] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[var(--color-accent)] transition-all duration-300"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          {/* Step 5: Complete */}
          {step === 'complete' && (
            <div className="py-8 text-center space-y-4">
              <div className="w-16 h-16 mx-auto rounded-full bg-[var(--color-success)]/20 flex items-center justify-center">
                <svg
                  className="w-8 h-8 text-[var(--color-success)]"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M5 13l4 4L19 7"
                  />
                </svg>
              </div>
              <div>
                <p className="text-[var(--color-text-primary)] font-medium">
                  Image uploaded successfully!
                </p>
                <p className="text-sm text-[var(--color-text-muted)] mt-1">
                  Applying colors to your pixels...
                </p>
              </div>
              <Button variant="primary" onClick={handleClose} fullWidth>
                Done
              </Button>
            </div>
          )}
        </Modal.Body>
      </div>
    </Modal>
  );
}
