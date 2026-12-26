"use client";
import ContentTierBadge from './ContentTierBadge';
import UpcomingBadge from './UpcomingBadge';
import { isUpcoming } from '@/lib/release';

interface AccessBadgeProps {
  status: string | null | undefined;
  scheduledAt: string | null | undefined;
  contentTierRank: number;
  userTierRank?: number;
  language: 'rw' | 'en';
  className?: string;
}

// Renders the Upcoming/Scheduled badge while content is not yet released,
// otherwise the normal Free/paid tier badge.
export default function AccessBadge({ status, scheduledAt, contentTierRank, userTierRank = 0, language, className }: AccessBadgeProps) {
  if (isUpcoming(status, scheduledAt)) {
    return <UpcomingBadge scheduledAt={scheduledAt} language={language} className={className} />;
  }
  return <ContentTierBadge contentTierRank={contentTierRank} userTierRank={userTierRank} language={language} className={className} />;
}
