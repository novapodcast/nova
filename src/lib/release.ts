// Shared release/visibility logic for scheduled content.
// Single source of truth used by public queries, badges, playback gating and the stream API.
//
// Release rule:
//   - status 'published'                              -> released
//   - status 'scheduled' AND scheduled_at <= now      -> released (automatic, server-time based)
//   - status 'scheduled' AND scheduled_at > now       -> visible but locked ("Upcoming: <Month Year>")
//   - status 'scheduled' AND no scheduled_at          -> visible but locked ("Scheduled")
//   - 'draft' / 'archived' / anything else            -> invisible and inaccessible

export type ReleaseStatus = string | null | undefined;

export function isReleased(status: ReleaseStatus, scheduledAt: string | null | undefined, now: Date = new Date()): boolean {
  if (status === 'published') return true;
  if (status === 'scheduled' && scheduledAt) {
    const t = new Date(scheduledAt).getTime();
    if (!Number.isNaN(t)) return t <= now.getTime();
  }
  return false;
}

// Visible on public listings/detail pages (but not necessarily playable)
export function isPubliclyVisible(status: ReleaseStatus): boolean {
  return status === 'published' || status === 'scheduled';
}

// Upcoming = visible but not yet released
export function isUpcoming(status: ReleaseStatus, scheduledAt: string | null | undefined, now: Date = new Date()): boolean {
  return isPubliclyVisible(status) && !isReleased(status, scheduledAt, now);
}

const RW_MONTHS = [
  'Mutarama', 'Gashyantare', 'Werurwe', 'Mata', 'Gicurasi', 'Kamena',
  'Nyakanga', 'Kanama', 'Nzeri', 'Ukwakira', 'Ugushyingo', 'Ukuboza',
];

const EN_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

// Label for unreleased scheduled content.
// With a date:    EN "Upcoming: January 2027" / RW "Bizaboneka: Mutarama 2027"
// Without a date: EN "Scheduled" / RW "Biteganyijwe"
export function upcomingLabel(scheduledAt: string | null | undefined, language: 'en' | 'rw'): string {
  if (scheduledAt) {
    const d = new Date(scheduledAt);
    if (!Number.isNaN(d.getTime())) {
      const months = language === 'rw' ? RW_MONTHS : EN_MONTHS;
      const prefix = language === 'rw' ? 'Bizaboneka' : 'Upcoming';
      return `${prefix}: ${months[d.getMonth()]} ${d.getFullYear()}`;
    }
  }
  return language === 'rw' ? 'Biteganyijwe' : 'Scheduled';
}
