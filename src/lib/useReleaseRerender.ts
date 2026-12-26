"use client";
import { useEffect, useState } from 'react';

// Forces a re-render the moment the soonest upcoming scheduled_at passes,
// so cards/badges/play buttons unlock automatically without a page refresh.
export function useReleaseRerender(timestamps: Array<string | null | undefined>): void {
  const [, setTick] = useState(0);
  const key = timestamps.filter(Boolean).join('|');
  useEffect(() => {
    const now = Date.now();
    const future = key
      .split('|')
      .filter(Boolean)
      .map((s) => new Date(s).getTime())
      .filter((t) => !Number.isNaN(t) && t > now);
    if (future.length === 0) return;
    const soonest = Math.min(...future);
    // +1s buffer so the comparison t <= now is definitely true after firing
    const ms = Math.min(soonest - now + 1000, 2147483647);
    const id = setTimeout(() => setTick((n) => n + 1), ms);
    return () => clearTimeout(id);
  }, [key]);
}
