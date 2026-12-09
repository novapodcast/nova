import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { verifyAdmin, getAdminClient } from '@/lib/auth/admin';
import { computeUserMetrics } from '@/lib/userMetrics';

export async function GET(request: NextRequest) {
  try {
    const authz = request.headers.get('authorization') || request.headers.get('Authorization');
    const token = authz?.startsWith('Bearer ') ? authz.substring('Bearer '.length) : undefined;
    if (!token) {
      return NextResponse.json({ error: 'Missing bearer token' }, { status: 401 });
    }

    const { isAdmin, adminClient, userClient } = await verifyAdmin(token);
    if (!isAdmin) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const clientForRead = getAdminClient(adminClient, userClient);

    // Parse date filters (fallback to last 30 days for date-scoped metrics)
    const { searchParams } = new URL(request.url);
    const endParam = searchParams.get('end');
    const startParam = searchParams.get('start');
    const endAt = endParam ? new Date(endParam) : new Date();
    const startAt = startParam ? new Date(startParam) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    if (isNaN(startAt.getTime()) || isNaN(endAt.getTime()) || startAt > endAt) {
      return NextResponse.json({ error: 'Invalid date range' }, { status: 400 });
    }
    const startISO = startAt.toISOString();
    const endISO = endAt.toISOString();
    const nowISO = new Date().toISOString();

    // Fetch all metrics with error handling
    const { count: totalUsers, error: usersError } = await clientForRead
      .from('profiles')
      .select('*', { count: 'exact', head: true });
    
    if (usersError) {
      console.error('Error fetching total users:', usersError);
    }

    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const { count: recentSignups, error: signupsError } = await clientForRead
      .from('profiles')
      .select('*', { count: 'exact', head: true })
      .gte('created_at', weekAgo)
      .lte('created_at', endISO);
    
    if (signupsError) {
      console.error('Error fetching recent signups:', signupsError);
    }

    // Active subscriptions: must have status='active' AND expires_at in the future (effective active)
    const { count: activeSubscriptions, error: subsError } = await clientForRead
      .from('user_subscriptions')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'active')
      .gt('expires_at', nowISO);
    
    if (subsError) {
      console.error('Error fetching active subscriptions:', subsError);
    }

    // Expired subscriptions: status='expired' OR status='active' but expires_at has passed
    const { count: expiredSubscriptions, error: expiredSubsError } = await clientForRead
      .from('user_subscriptions')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'expired');
    
    if (expiredSubsError) {
      console.error('Error fetching expired subscriptions:', expiredSubsError);
    }

    // Also count active-but-past-expiry as effectively expired
    const { count: activeButExpired, error: activeButExpiredError } = await clientForRead
      .from('user_subscriptions')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'active')
      .lte('expires_at', nowISO);
    
    if (activeButExpiredError) {
      console.error('Error fetching active-but-expired subscriptions:', activeButExpiredError);
    }

    const totalExpiredSubscriptions = (expiredSubscriptions || 0) + (activeButExpired || 0);

    // Total payment count (all succeeded, all time)
    const { count: paymentCount, error: paymentCountError } = await clientForRead
      .from('payments')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'succeeded');
    
    if (paymentCountError) {
      console.error('Error fetching payment count:', paymentCountError);
    }

    // ALL succeeded payments for total revenue (not date-filtered)
    const { data: allPayments, error: allPaymentsError } = await clientForRead
      .from('payments')
      .select('amount, currency, status, created_at, user_id')
      .eq('status', 'succeeded');
    
    if (allPaymentsError) {
      console.error('Error fetching all payments:', allPaymentsError);
    }

    // Date-filtered payments for date-scoped metrics
    const { data: payments, error: paymentsError } = await clientForRead
      .from('payments')
      .select('amount, currency, status, created_at, user_id')
      .eq('status', 'succeeded')
      .gte('created_at', startISO)
      .lte('created_at', endISO);
    
    if (paymentsError) {
      console.error('Error fetching date-filtered payments:', paymentsError);
    }
    
    // Total revenue from ALL succeeded payments (all time)
    const totalRevenue = allPayments?.reduce((sum: number, p: any) => sum + (p.currency === 'RWF' ? p.amount || 0 : 0), 0) || 0;
    // Date-filtered revenue
    const periodRevenue = payments?.reduce((sum: number, p: any) => sum + (p.currency === 'RWF' ? p.amount || 0 : 0), 0) || 0;

    const { count: totalEpisodes, error: episodesError } = await clientForRead
      .from('episodes')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'published');
    
    if (episodesError) {
      console.error('Error fetching total episodes:', episodesError);
    }

    // Count premium episodes (episodes with access_tier_id that has rank > 0)
    const { data: premiumEpisodesData, error: premiumError } = await clientForRead
      .from('episodes')
      .select('id, access_tier_id, podcast:podcasts!inner(access_tier_id)')
      .eq('status', 'published')
      .not('access_tier_id', 'is', null);
    
    if (premiumError) {
      console.error('Error fetching premium episodes:', premiumError);
    }
    
    // Also count episodes that inherit premium access from podcast
    const { data: inheritedPremiumData, error: inheritedError } = await clientForRead
      .from('episodes')
      .select('id, access_tier_id, podcast:podcasts!inner(access_tier_id)')
      .eq('status', 'published')
      .is('access_tier_id', null);
    
    if (inheritedError) {
      console.error('Error fetching inherited premium episodes:', inheritedError);
    }
    
    // Get all tier IDs to check ranks
    const allTierIds = new Set<string>();
    premiumEpisodesData?.forEach((ep: any) => {
      if (ep.access_tier_id) allTierIds.add(ep.access_tier_id);
    });
    inheritedPremiumData?.forEach((ep: any) => {
      if (ep.podcast?.access_tier_id) allTierIds.add(ep.podcast.access_tier_id);
    });
    
    const { data: tiersForCount } = await clientForRead
      .from('pricing_tiers')
      .select('id, rank')
      .in('id', Array.from(allTierIds));
    
    const tierRankMap = new Map<string, number>((tiersForCount || []).map((t: any) => [t.id, t.rank as number]));
    
    let premiumEpisodes = 0;
    premiumEpisodesData?.forEach((ep: any) => {
      const rank = tierRankMap.get(ep.access_tier_id);
      if (rank !== undefined && rank > 0) premiumEpisodes++;
    });
    inheritedPremiumData?.forEach((ep: any) => {
      const rank = tierRankMap.get(ep.podcast?.access_tier_id);
      if (rank !== undefined && rank > 0) premiumEpisodes++;
    });

    // Revenue by plan: use ALL succeeded payments, map each to the user's subscription plan
    const allPayingUserIds = Array.from(new Set(allPayments?.map((p: any) => p.user_id).filter(Boolean) || []));
    const { data: subsWithPlan } = await clientForRead
      .from('user_subscriptions')
      .select('user_id, plan_id')
      .in('user_id', allPayingUserIds.length ? allPayingUserIds : ['no-users']);
    const planIds = Array.from(new Set(subsWithPlan?.map((s: any) => s.plan_id).filter(Boolean) || []));
    const { data: tiers } = await clientForRead
      .from('pricing_tiers')
      .select('id, display_name_en, plan_name')
      .in('id', planIds.length ? planIds : ['no-plans']);
    const tierNames = new Map<string, string>((tiers || []).map((t: any) => [t.id, t.display_name_en || t.plan_name || 'Unknown']));
    const userPlan = new Map<string, string>((subsWithPlan || []).map((s: any) => [s.user_id, tierNames.get(s.plan_id) || 'Unknown']));

    const revenueByPlan: Record<string, { revenue: number; count: number }> = {};
    allPayments?.forEach((p: any) => {
      const plan: string = userPlan.get(p.user_id) || 'Unknown';
      if (!revenueByPlan[plan]) {
        revenueByPlan[plan] = { revenue: 0, count: 0 };
      }
      revenueByPlan[plan]!.revenue += p.currency === 'RWF' ? p.amount || 0 : 0;
      revenueByPlan[plan]!.count++;
    });

    const { data: favoritesData, error: favError } = await clientForRead
      .from('favorites')
      .select('episode_id, episodes(title_en, title_rw)');
    
    if (favError) {
      console.error('Error fetching favorites:', favError);
    }

    const episodeFavCounts: Record<string, { title: string; count: number }> = {};
    favoritesData?.forEach((fav: any) => {
      const title = fav.episodes?.title_en || fav.episodes?.title_rw || 'Unknown';
      if (!episodeFavCounts[fav.episode_id]) {
        episodeFavCounts[fav.episode_id] = { title, count: 0 };
      }
      episodeFavCounts[fav.episode_id].count++;
    });

    const topEpisodes = Object.values(episodeFavCounts)
      .sort((a, b) => b.count - a.count)
      .slice(0, 5)
      .map((e) => ({ title: e.title, favorites: e.count }));

    // Optional: listens aggregations (if table exists and has data)
    let listensByEpisode: Array<{ episode_id: string; title: string; listens: number }> = [];
    let listensByCategory: Array<{ category: string; listens: number }> = [];
    let dailyListens: Array<{ date: string; listens: number }> = [];
    try {
      // Count listens grouped by episode within date window
      const { data: listenRows, error: listensError } = await clientForRead
        .from('playback_events')
        .select('episode_id, created_at')
        .eq('event_type', 'episode_started')
        .not('episode_id', 'is', null)
        .gte('created_at', startISO)
        .lte('created_at', endISO);

      if (listensError) throw listensError;

      const byEpisode = new Map<string, number>();
      const byDate = new Map<string, number>();
      for (const r of listenRows || []) {
        byEpisode.set(r.episode_id, (byEpisode.get(r.episode_id) || 0) + 1);
        const d = new Date(r.created_at).toISOString().slice(0, 10);
        byDate.set(d, (byDate.get(d) || 0) + 1);
      }

      // Fetch episode titles and categories
      const ids = Array.from(byEpisode.keys());
      if (ids.length > 0) {
        const { data: eps } = await clientForRead
          .from('episodes')
          .select('id, title_en, title_rw, categories')
          .in('id', ids);

        const catCounts = new Map<string, number>();
        for (const ep of eps || []) {
          const listens = byEpisode.get(ep.id) || 0;
          const title = ep.title_en || ep.title_rw || 'Untitled';
          listensByEpisode.push({ episode_id: ep.id, title, listens });

          const cats: string[] = (ep as any).categories || [];
          for (const c of cats) {
            catCounts.set(c, (catCounts.get(c) || 0) + listens);
          }
        }
        listensByEpisode.sort((a, b) => b.listens - a.listens);
        listensByCategory = Array.from(catCounts.entries()).map(([category, listens]) => ({ category, listens }))
          .sort((a, b) => b.listens - a.listens);
      }

      dailyListens = Array.from(byDate.entries()).map(([date, listens]) => ({ date, listens }))
        .sort((a, b) => a.date.localeCompare(b.date));
    } catch (e) {
      // If listens table is not present, skip silently
    }

    const revenueByPlanArray = Object.entries(revenueByPlan).map(([plan, data]) => ({
      plan,
      revenue: data.revenue,
      count: data.count,
    }));

    // ---- User metrics (auth.users is the authoritative account table) ----
    // Definitions:
    //   total      = all registered auth.users accounts
    //   newUsers   = accounts created within [start,end]
    //   returning  = accounts created before start AND last_sign_in_at within [start,end]
    //                (activity signal = sign-in; no playback/analytics events exist yet)
    //   paidUsers  = distinct users with user_subscriptions status='active',
    //                expires_at > now, and pricing_tiers.rank > 0 (mirrors get_user_tier_rank)
    //   freeUsers  = total - paidUsers (no sub / expired / cancelled / past_due / rank 0)
    let usersBlock: any = { unavailable: false };
    let totalRegistered = 0;
    if (!adminClient) {
      // Service-role key not configured: auth.admin.* is unavailable.
      usersBlock = { unavailable: true, reason: 'service_role_not_configured' };
    } else {
      try {
        type AuthUserLite = { id: string; created_at?: string; last_sign_in_at?: string | null };
        const allUsers: AuthUserLite[] = [];
        let truncated = false;
        for (let page = 1; page <= 50; page++) {
          const { data, error } = await adminClient.auth.admin.listUsers({ page, perPage: 1000 });
          if (error) throw error;
          const batch: AuthUserLite[] = data?.users || [];
          allUsers.push(...batch);
          if (batch.length < 1000) break;
          if (page === 50) truncated = true;
        }

        // Admin accounts (informational; profiles coverage may be incomplete)
        const { data: adminProfiles } = await clientForRead
          .from('profiles')
          .select('id')
          .eq('is_admin', true);
        const adminIds = new Set((adminProfiles || []).map((p: any) => p.id));

        // Paid users: active + unexpired subscription on a paid tier (rank > 0)
        const { data: activeSubs } = await clientForRead
          .from('user_subscriptions')
          .select('user_id, plan_id')
          .eq('status', 'active')
          .gt('expires_at', nowISO);
        const paidPlanIds = new Set(
          (activeSubs || []).map((s: any) => s.plan_id).filter(Boolean),
        );
        const { data: paidTiers } = paidPlanIds.size
          ? await clientForRead
              .from('pricing_tiers')
              .select('id')
              .in('id', Array.from(paidPlanIds))
              .gt('rank', 0)
          : { data: [] };
        const paidTierIds = new Set((paidTiers || []).map((t: any) => t.id));
        const paidUserIds = new Set<string>(
          (activeSubs || [])
            .filter((s: any) => s.plan_id && paidTierIds.has(s.plan_id))
            .map((s: any) => s.user_id as string),
        );

        totalRegistered = allUsers.length;
        usersBlock = computeUserMetrics(allUsers, paidUserIds, startAt, endAt, adminIds.size, truncated);
      } catch (e) {
        console.error('Error computing user metrics:', e);
        usersBlock = { unavailable: true, reason: 'query_failed' };
      }
    }

    return NextResponse.json({
      // totalUsers prefers the authoritative auth.users count when service role
      // is available; otherwise falls back to the legacy profiles count.
      totalUsers: usersBlock.unavailable ? totalUsers || 0 : totalRegistered,
      totalUsersSource: usersBlock.unavailable ? 'profiles' : 'auth.users',
      users: usersBlock,
      activeSubscriptions: activeSubscriptions || 0,
      expiredSubscriptions: totalExpiredSubscriptions,
      totalRevenue,
      periodRevenue,
      paymentCount: paymentCount || 0,
      totalEpisodes: totalEpisodes || 0,
      premiumEpisodes: premiumEpisodes || 0,
      recentSignups: recentSignups || 0,
      topEpisodes,
      revenueByPlan: revenueByPlanArray,
      listensByEpisode,
      listensByCategory,
      dailyListens,
    });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || 'Unexpected error' }, { status: 500 });
  }
}
