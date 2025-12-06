'use client';

// =============================================================================
// Rental Section - Rental UI for PixelModal
// =============================================================================

import { useState, useCallback, useEffect } from 'react';
import { Button } from '@/shared/components/ui/Button';
import { Spinner } from '@/shared/components/ui/Spinner';
import { rentalService } from '@/core/services/rental.service';
import { useTransactions } from '@/core/providers/TransactionProvider';
import type { RentalListing, RentalInfo } from '@/core/contracts/types';

interface RentalSectionProps {
  x: number;
  y: number;
  isOwner: boolean;
  isConnected: boolean;
  walletAddress: string | null;
  onRefresh: () => void;
}

export function RentalSection({
  x,
  y,
  isOwner,
  isConnected,
  walletAddress,
  onRefresh,
}: RentalSectionProps) {
  const { startTransaction, updateStatus, completeTransaction } = useTransactions();

  const [listing, setListing] = useState<RentalListing | null>(null);
  const [rentalInfo, setRentalInfo] = useState<RentalInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);

  // List form state
  const [showListForm, setShowListForm] = useState(false);
  const [pricePerDay, setPricePerDay] = useState('1');
  const [minDays, setMinDays] = useState('1');
  const [maxDays, setMaxDays] = useState('30');

  // Rent form state
  const [showRentForm, setShowRentForm] = useState(false);
  const [rentDays, setRentDays] = useState('7');
  const [rentPrice, setRentPrice] = useState<number | null>(null);

  // Check if rental is enabled
  const rentalEnabled = rentalService.isEnabled();

  // Fetch rental data
  useEffect(() => {
    if (!rentalEnabled) {
      setLoading(false);
      return;
    }

    const fetchRentalData = async () => {
      setLoading(true);
      try {
        const [listingData, rentalData] = await Promise.all([
          rentalService.getListing(x, y),
          rentalService.getRentalInfo(x, y),
        ]);
        setListing(listingData);
        setRentalInfo(rentalData);
      } catch (error) {
        console.error('Failed to fetch rental data:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchRentalData();
  }, [x, y, rentalEnabled]);

  // Calculate rent price when duration changes
  useEffect(() => {
    if (!showRentForm || !listing) return;

    const calculatePrice = async () => {
      const days = parseInt(rentDays, 10);
      if (isNaN(days) || days <= 0) {
        setRentPrice(null);
        return;
      }

      const price = await rentalService.calculateRentalPrice(x, y, days);
      setRentPrice(price?.totalXLM ?? null);
    };

    calculatePrice();
  }, [showRentForm, listing, rentDays, x, y]);

  // Handle list for rent
  const handleList = useCallback(async () => {
    if (!walletAddress) return;

    const price = parseFloat(pricePerDay);
    const min = parseInt(minDays, 10);
    const max = parseInt(maxDays, 10);

    if (isNaN(price) || price <= 0 || isNaN(min) || min <= 0 || isNaN(max) || max < min) {
      return;
    }

    setIsProcessing(true);
    const txId = startTransaction('list_for_rent', `Listing pixel (${x}, ${y}) for rent`, { x, y });

    try {
      updateStatus(txId, 'signing');
      const result = await rentalService.listForRent(walletAddress, x, y, price, min, max);
      completeTransaction(txId, result);

      if (result.success) {
        setShowListForm(false);
        // Refresh rental data
        const newListing = await rentalService.getListing(x, y);
        setListing(newListing);
        onRefresh();
      }
    } catch (error) {
      completeTransaction(txId, {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to list',
      });
    } finally {
      setIsProcessing(false);
    }
  }, [walletAddress, x, y, pricePerDay, minDays, maxDays, startTransaction, updateStatus, completeTransaction, onRefresh]);

  // Handle unlist
  const handleUnlist = useCallback(async () => {
    if (!walletAddress) return;

    setIsProcessing(true);
    const txId = startTransaction('unlist', `Removing pixel (${x}, ${y}) from rental`, { x, y });

    try {
      updateStatus(txId, 'signing');
      const result = await rentalService.unlist(walletAddress, x, y);
      completeTransaction(txId, result);

      if (result.success) {
        setListing(null);
        onRefresh();
      }
    } catch (error) {
      completeTransaction(txId, {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to unlist',
      });
    } finally {
      setIsProcessing(false);
    }
  }, [walletAddress, x, y, startTransaction, updateStatus, completeTransaction, onRefresh]);

  // Handle rent
  const handleRent = useCallback(async () => {
    if (!walletAddress) return;

    const days = parseInt(rentDays, 10);
    if (isNaN(days) || days <= 0) return;

    setIsProcessing(true);
    const txId = startTransaction('rent', `Renting pixel (${x}, ${y}) for ${days} days`, { x, y, days });

    try {
      updateStatus(txId, 'signing');
      const result = await rentalService.rent(walletAddress, x, y, days);
      completeTransaction(txId, result);

      if (result.success) {
        setShowRentForm(false);
        // Refresh rental data
        const [newListing, newRental] = await Promise.all([
          rentalService.getListing(x, y),
          rentalService.getRentalInfo(x, y),
        ]);
        setListing(newListing);
        setRentalInfo(newRental);
        onRefresh();
      }
    } catch (error) {
      completeTransaction(txId, {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to rent',
      });
    } finally {
      setIsProcessing(false);
    }
  }, [walletAddress, x, y, rentDays, startTransaction, updateStatus, completeTransaction, onRefresh]);

  // Handle dispute
  const handleDispute = useCallback(async () => {
    if (!walletAddress) return;

    setIsProcessing(true);
    const txId = startTransaction('dispute', `Disputing rental for pixel (${x}, ${y})`, { x, y });

    try {
      updateStatus(txId, 'signing');
      const result = await rentalService.dispute(walletAddress, x, y);
      completeTransaction(txId, result);

      if (result.success) {
        const newRental = await rentalService.getRentalInfo(x, y);
        setRentalInfo(newRental);
        onRefresh();
      }
    } catch (error) {
      completeTransaction(txId, {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to dispute',
      });
    } finally {
      setIsProcessing(false);
    }
  }, [walletAddress, x, y, startTransaction, updateStatus, completeTransaction, onRefresh]);

  if (!rentalEnabled) {
    return null;
  }

  if (loading) {
    return (
      <div className="mt-4 pt-4 border-t border-[var(--color-border)]">
        <div className="flex items-center justify-center py-2">
          <Spinner size="sm" label="Loading rental info..." />
        </div>
      </div>
    );
  }

  const isRented = rentalInfo !== null && rentalInfo.daysRemaining > 0;
  const isRenter = rentalInfo?.renter === walletAddress;
  const canRent = listing?.active && !isRented && !isOwner && isConnected;

  return (
    <div className="mt-4 pt-4 border-t border-[var(--color-border)]">
      <h4 className="text-sm font-medium text-[var(--color-text-primary)] mb-3">
        Rental
      </h4>

      {/* Active Rental Info */}
      {isRented && rentalInfo && (
        <div className="mb-3 p-3 rounded-[var(--radius-md)] bg-[var(--color-accent)]/10 border border-[var(--color-accent)]/30">
          <p className="text-sm text-[var(--color-accent)] font-medium">
            Currently Rented
          </p>
          <div className="mt-2 space-y-1 text-xs text-[var(--color-text-muted)]">
            <p>Renter: {rentalInfo.renter.slice(0, 8)}...{rentalInfo.renter.slice(-4)}</p>
            <p>Expires: {rentalInfo.expiresAt.toLocaleDateString()} ({rentalInfo.daysRemaining} days left)</p>
            {rentalInfo.disputed && (
              <p className="text-[var(--color-warning)]">⚠️ Disputed</p>
            )}
          </div>
          {/* Dispute button for owner or renter */}
          {(isOwner || isRenter) && !rentalInfo.disputed && (
            <Button
              onClick={handleDispute}
              variant="ghost"
              size="sm"
              className="mt-2"
              disabled={isProcessing}
            >
              Open Dispute
            </Button>
          )}
        </div>
      )}

      {/* Listing Info */}
      {listing?.active && !isRented && (
        <div className="mb-3 p-3 rounded-[var(--radius-md)] bg-[var(--color-surface)]">
          <p className="text-sm text-[var(--color-success)] font-medium">
            Available for Rent
          </p>
          <div className="mt-2 space-y-1 text-xs text-[var(--color-text-muted)]">
            <p>Price: {listing.pricePerDayXLM.toFixed(2)} XLM/day</p>
            <p>Duration: {listing.minDurationDays}-{listing.maxDurationDays} days</p>
          </div>
        </div>
      )}

      {/* Owner Actions */}
      {isOwner && !isRented && (
        <div className="space-y-2">
          {listing?.active ? (
            <Button
              onClick={handleUnlist}
              variant="secondary"
              size="sm"
              fullWidth
              disabled={isProcessing}
              isLoading={isProcessing}
            >
              Remove from Rental
            </Button>
          ) : showListForm ? (
            <div className="space-y-3">
              <div>
                <label className="block text-xs text-[var(--color-text-muted)] mb-1">
                  Price per day (XLM)
                </label>
                <input
                  type="number"
                  value={pricePerDay}
                  onChange={(e) => setPricePerDay(e.target.value)}
                  min="0.01"
                  step="0.01"
                  className="w-full px-3 py-2 rounded-[var(--radius-md)] bg-[var(--color-surface-elevated)] border border-[var(--color-border)] text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)] focus:border-transparent"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs text-[var(--color-text-muted)] mb-1">
                    Min days
                  </label>
                  <input
                    type="number"
                    value={minDays}
                    onChange={(e) => setMinDays(e.target.value)}
                    min="1"
                    className="w-full px-3 py-2 rounded-[var(--radius-md)] bg-[var(--color-surface-elevated)] border border-[var(--color-border)] text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)] focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[var(--color-text-muted)] mb-1">
                    Max days
                  </label>
                  <input
                    type="number"
                    value={maxDays}
                    onChange={(e) => setMaxDays(e.target.value)}
                    min="1"
                    className="w-full px-3 py-2 rounded-[var(--radius-md)] bg-[var(--color-surface-elevated)] border border-[var(--color-border)] text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)] focus:border-transparent"
                  />
                </div>
              </div>
              <div className="flex gap-2">
                <Button
                  onClick={() => setShowListForm(false)}
                  variant="ghost"
                  size="sm"
                  className="flex-1"
                >
                  Cancel
                </Button>
                <Button
                  onClick={handleList}
                  variant="primary"
                  size="sm"
                  className="flex-1"
                  disabled={isProcessing}
                  isLoading={isProcessing}
                >
                  List
                </Button>
              </div>
            </div>
          ) : (
            <Button
              onClick={() => setShowListForm(true)}
              variant="secondary"
              size="sm"
              fullWidth
            >
              List for Rent
            </Button>
          )}
        </div>
      )}

      {/* Rent Actions */}
      {canRent && listing && (
        <div className="space-y-2">
          {showRentForm ? (
            <div className="space-y-3">
              <div>
                <label className="block text-xs text-[var(--color-text-muted)] mb-1">
                  Duration (days)
                </label>
                <input
                  type="number"
                  value={rentDays}
                  onChange={(e) => setRentDays(e.target.value)}
                  min={listing.minDurationDays}
                  max={listing.maxDurationDays}
                  className="w-full px-3 py-2 rounded-[var(--radius-md)] bg-[var(--color-surface-elevated)] border border-[var(--color-border)] text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)] focus:border-transparent"
                />
              </div>
              {rentPrice !== null && (
                <p className="text-sm text-[var(--color-text-secondary)]">
                  Total: <span className="font-semibold">{rentPrice.toFixed(2)} XLM</span>
                </p>
              )}
              <div className="flex gap-2">
                <Button
                  onClick={() => setShowRentForm(false)}
                  variant="ghost"
                  size="sm"
                  className="flex-1"
                >
                  Cancel
                </Button>
                <Button
                  onClick={handleRent}
                  variant="primary"
                  size="sm"
                  className="flex-1"
                  disabled={isProcessing || rentPrice === null}
                  isLoading={isProcessing}
                >
                  Rent
                </Button>
              </div>
            </div>
          ) : (
            <Button
              onClick={() => setShowRentForm(true)}
              variant="secondary"
              size="sm"
              fullWidth
            >
              Rent This Pixel
            </Button>
          )}
        </div>
      )}

      {/* Not available message */}
      {!isOwner && !canRent && !isRented && (
        <p className="text-xs text-[var(--color-text-muted)]">
          This pixel is not available for rent.
        </p>
      )}
    </div>
  );
}
