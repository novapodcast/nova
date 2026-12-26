"use client";
import { upcomingLabel } from '@/lib/release';

interface UpcomingBadgeProps {
  scheduledAt: string | null | undefined;
  language: 'rw' | 'en';
  className?: string;
}

// Shown in place of the Free/paid tier badge while content is scheduled but not yet released.
export default function UpcomingBadge({ scheduledAt, language, className = '' }: UpcomingBadgeProps) {
  const base = 'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap';
  const palette = 'bg-amber-500/10 text-amber-400 ring-1 ring-amber-500/25';
  return (
    <span className={`${base} ${palette} ${className}`}>
      <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
      {upcomingLabel(scheduledAt, language)}
    </span>
  );
}
