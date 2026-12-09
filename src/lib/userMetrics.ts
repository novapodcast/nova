// Pure user-metric aggregation for the admin analytics endpoint.
// Kept dependency-free so it can run in tests or preview tooling with real rows.
//
// Definitions:
//   total      = all registered auth.users accounts
//   newUsers   = accounts created within [startAt,endAt]
//   returning  = accounts created before the bucket/range start AND whose
//                last_sign_in_at falls inside it (activity signal = sign-in;
//                no playback/analytics events exist yet)
//   paidUsers  = caller-provided set of users on active unexpired paid tiers
//   freeUsers  = total - paidUsers

export type AuthUserLite = {
  id: string;
  created_at?: string;
  last_sign_in_at?: string | null;
};

export type UserMetrics = {
  unavailable: false;
  total: number;
  adminAccounts: number;
  newUsers: number;
  returningUsers: number;
  paidUsers: number;
  freeUsers: number;
  growth: Array<{ period: string; newUsers: number; totalUsers: number }>;
  activity: Array<{ period: string; newUsers: number; returningUsers: number }>;
  truncated: boolean;
};

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export function computeUserMetrics(
  users: AuthUserLite[],
  paidUserIds: ReadonlySet<string>,
  startAt: Date,
  endAt: Date,
  adminAccounts = 0,
  truncated = false,
): UserMetrics {
  const startMs = startAt.getTime();
  const endMs = endAt.getTime();
  const times = users.map((u) => ({
    id: u.id,
    created: u.created_at ? new Date(u.created_at).getTime() : NaN,
    signedIn: u.last_sign_in_at ? new Date(u.last_sign_in_at).getTime() : NaN,
  }));

  let newUsers = 0;
  let returningUsers = 0;
  for (const u of times) {
    if (u.created >= startMs && u.created <= endMs) newUsers++;
    if (u.created < startMs && u.signedIn >= startMs && u.signedIn <= endMs) returningUsers++;
  }

  const paidUsers = users.filter((u) => paidUserIds.has(u.id)).length;
  const total = users.length;

  // Monthly growth from first signup through endAt
  const monthKey = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  const monthCounts = new Map<string, number>();
  let firstCreated: Date | null = null;
  for (const u of times) {
    if (isNaN(u.created)) continue;
    const d = new Date(u.created);
    if (!firstCreated || d < firstCreated) firstCreated = d;
    const k = monthKey(d);
    monthCounts.set(k, (monthCounts.get(k) || 0) + 1);
  }
  const growth: UserMetrics['growth'] = [];
  if (firstCreated) {
    const cursor = new Date(Date.UTC(firstCreated.getUTCFullYear(), firstCreated.getUTCMonth(), 1));
    const lastMonth = new Date(Date.UTC(endAt.getUTCFullYear(), endAt.getUTCMonth(), 1));
    let cumulative = 0;
    while (cursor <= lastMonth) {
      const k = monthKey(cursor);
      const n = monthCounts.get(k) || 0;
      cumulative += n;
      growth.push({ period: k, newUsers: n, totalUsers: cumulative });
      cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    }
  }

  // Weekly buckets inside the range, clipped to [startAt, endAt]
  const activity: UserMetrics['activity'] = [];
  for (let b = Math.floor(startMs / WEEK_MS) * WEEK_MS; b <= endMs; b += WEEK_MS) {
    const bLo = Math.max(b, startMs);
    const bEnd = Math.min(b + WEEK_MS, endMs + 1);
    let nw = 0;
    let ret = 0;
    for (const u of times) {
      if (u.created >= bLo && u.created < bEnd) nw++;
      if (u.created < bLo && u.signedIn >= bLo && u.signedIn < bEnd) ret++;
    }
    activity.push({ period: new Date(b).toISOString().slice(0, 10), newUsers: nw, returningUsers: ret });
  }

  return {
    unavailable: false,
    total,
    adminAccounts,
    newUsers,
    returningUsers,
    paidUsers,
    freeUsers: total - paidUsers,
    growth,
    activity,
    truncated,
  };
}
