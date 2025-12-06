'use client';

// =============================================================================
// Home Page - Main Canvas View
// Optimized with lazy loading for non-critical components
// =============================================================================

import dynamic from 'next/dynamic';
import { Header } from '@/shared/components/layout/Header';
import { Footer } from '@/shared/components/layout/Footer';
import { PixelCanvas } from '@/features/canvas/components/PixelCanvas';
import { usePixels } from '@/core/providers/PixelProvider';
import { Spinner } from '@/shared/components/ui/Spinner';

// Lazy load modals - they're not needed on initial render
const PixelModal = dynamic(
  () => import('@/features/pixel/components/PixelModal').then(mod => mod.PixelModal),
  { ssr: false }
);

const AreaPurchaseModal = dynamic(
  () => import('@/features/pixel/components/AreaPurchaseModal').then(mod => mod.AreaPurchaseModal),
  { ssr: false }
);

const TransactionToast = dynamic(
  () => import('@/features/transactions/components/TransactionToast').then(mod => mod.TransactionToast),
  { ssr: false }
);

export default function Home() {
  const { state: pixelState } = usePixels();

  // Show loading while grid config loads
  if (pixelState.loadingConfig && !pixelState.gridConfig) {
    return (
      <div className="h-screen flex items-center justify-center bg-[var(--color-background)]">
        <Spinner size="lg" label="Loading Astro Wall..." />
      </div>
    );
  }

  // Show error if config failed
  if (pixelState.error && !pixelState.gridConfig) {
    return (
      <div className="h-screen flex flex-col items-center justify-center bg-[var(--color-background)] p-4">
        <div className="text-center max-w-md">
          <h1 className="text-xl font-semibold text-[var(--color-text-primary)] mb-2">
            Unable to Connect
          </h1>
          <p className="text-[var(--color-text-muted)] mb-4">
            Could not connect to the Astro Wall contract. Please check your network connection
            and try again.
          </p>
          <p className="text-sm text-[var(--color-error)]">{pixelState.error}</p>
          <button
            onClick={() => window.location.reload()}
            className="mt-4 px-4 py-2 bg-[var(--color-accent)] text-[var(--color-text-inverse)] rounded-[var(--radius-md)] hover:opacity-90 transition-opacity"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col bg-[var(--color-background)]">
      {/* Header */}
      <Header />

      {/* Main Canvas Area */}
      <main className="flex-1 relative overflow-hidden">
        <PixelCanvas />
      </main>

      {/* Footer */}
      <Footer />

      {/* Modal for single pixel interaction */}
      <PixelModal />

      {/* Modal for area purchase */}
      <AreaPurchaseModal />

      {/* Transaction status toast */}
      <TransactionToast />
    </div>
  );
}
