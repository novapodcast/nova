"use client";
import { useEffect, useRef, useState, useCallback } from 'react';
import Link from 'next/link';
import Head from 'next/head';
import Image from 'next/image';
import { supabase } from '@/lib/supabaseClient';
import { getCache, setCache } from '@/lib/cache';
import { useLanguage } from '../../../contexts/LanguageContext';
import { t } from '../../../lib/i18n';
import FavoriteButton from '@/components/FavoriteButton';
import ShareButton from '@/components/ShareButton';
import AccessBadge from '@/components/AccessBadge';
import { isReleased, isUpcoming } from '@/lib/release';
import { useReleaseRerender } from '@/lib/useReleaseRerender';
import { fetchUserTierRank, fetchEpisodeTierRank } from '@/lib/entitlements';
import { useResumePlayback } from '@/lib/useResumePlayback';

function generateUUID(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

type ListenQueueItem = {
  id: string;
  episode_id: string;
  session_id: string;
  duration_seconds: number;
  completed: boolean;
  language: string;
  attempt: number;
  next_retry_at: number;
};

const MAX_RETRIES = 5;
const BASE_DELAY_MS = 1000;
const QUEUE_KEY = 'nova_listen_queue_v1';

function getQueue(): ListenQueueItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function setQueue(queue: ListenQueueItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
  } catch {}
}

function removeFromQueue(id: string): void {
  const queue = getQueue();
  setQueue(queue.filter((item) => item.id !== id));
}

function addToQueue(item: Omit<ListenQueueItem, 'id' | 'attempt' | 'next_retry_at'>): void {
  const queue = getQueue();
  const newItem: ListenQueueItem = {
    ...item,
    id: generateUUID(),
    attempt: 0,
    next_retry_at: Date.now(),
  };
  queue.push(newItem);
  setQueue(queue);
}

function processQueueFlush(sendFn: (item: ListenQueueItem) => Promise<boolean>): void {
  const now = Date.now();
  const queue = getQueue();
  queue.forEach((item) => {
    if (item.next_retry_at <= now) {
      sendFn(item).then((ok) => {
        if (ok) {
          removeFromQueue(item.id);
        } else {
          const nextAttempt = item.attempt + 1;
          if (nextAttempt > MAX_RETRIES) {
            removeFromQueue(item.id);
            return;
          }
          const delay = Math.min(BASE_DELAY_MS * Math.pow(2, nextAttempt), 30000);
          const updated: ListenQueueItem = {
            ...item,
            attempt: nextAttempt,
            next_retry_at: now + delay,
          };
          const q = getQueue();
          const idx = q.findIndex((i) => i.id === item.id);
          if (idx !== -1) {
            q[idx] = updated;
            setQueue(q);
          }
        }
      });
    }
  });
}

interface Props { params: { id: string } }

interface Episode {
  id: string;
  title_en: string | null;
  title_rw: string | null;
  description_en?: string | null;
  description_rw?: string | null;
  cover_image_url: string | null;
  audio_url?: string | null;
  duration_seconds: number | null;
  published_at: string | null;
  podcast_id?: string | null;
  categories?: string[] | null;
  status?: string | null;
  scheduled_at?: string | null;
  podcasts?: {
    title_en: string | null;
    title_rw: string | null;
    status?: string | null;
    scheduled_at?: string | null;
  };
}

export default function EpisodeDetailPage({ params }: Props) {
  const { language } = useLanguage();
  const [episode, setEpisode] = useState<Episode | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [relatedEpisodes, setRelatedEpisodes] = useState<Episode[]>([]);
  const [streamUrl, setStreamUrl] = useState<string | null>(null);
  const [loadingStream, setLoadingStream] = useState<boolean>(false);
  const [upgradeRequired, setUpgradeRequired] = useState<{ user_tier_rank: number; content_tier_rank: number } | null>(null);
  const [userTierRank, setUserTierRank] = useState(0);
  const [contentTierRank, setContentTierRank] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const isPlayingRef = useRef<boolean>(false);
  const lastTimeRef = useRef<number>(0);
  const accRef = useRef<number>(0);
  const sessionIdRef = useRef<string>('');
  const isOnlineRef = useRef<boolean>(true);
  const { onLoadedMetadata: onLoadedMetadataResume } = useResumePlayback(params.id);
  useReleaseRerender([episode?.scheduled_at, episode?.podcasts?.scheduled_at]);

  useEffect(() => {
    const cacheKey = `episode_${params.id}_v2`;
    const cached = getCache<Episode>(cacheKey);
    if (cached) {
      setEpisode(cached);
      setLoading(false);
    }

    const load = async () => {
      const { data, error: fetchError } = await supabase
        .from('episodes')
        .select(`
          id,
          title_en,
          title_rw,
          description_en,
          description_rw,
          cover_image_url,
          audio_url,
          duration_seconds,
          published_at,
          podcast_id,
          categories,
          status,
          scheduled_at,
          podcasts!inner(title_en, title_rw, status, scheduled_at)
        `)
        .eq('id', params.id)
        .eq('is_active', true)
        .in('status', ['published', 'scheduled'])
        .single();

      if (fetchError || !data) {
        setError(true);
        setLoading(false);
        return;
      }

      const rawData = data as any;
      const ep: Episode = {
        ...rawData,
        podcasts: Array.isArray(rawData.podcasts) && rawData.podcasts.length > 0 ? rawData.podcasts[0] : rawData.podcasts,
      };
      setEpisode(ep);
      setCache(cacheKey, { ...ep, audio_url: null }, 5 * 60 * 1000);
      setLoading(false);

      fetchUserTierRank().then(setUserTierRank).catch(() => {});
      fetchEpisodeTierRank(params.id).then(setContentTierRank).catch(() => {});

      // Fetch related episodes by categories
      if (ep.categories && ep.categories.length > 0) {
        const { data: related } = await supabase
          .from('episodes')
          .select('id, title_en, title_rw, cover_image_url, duration_seconds, published_at, categories, status, scheduled_at')
          .eq('is_active', true)
          .in('status', ['published', 'scheduled'])
          .neq('id', params.id)
          .limit(4);

        if (related) {
          const filtered = related.filter((r: any) =>
            r.categories?.some((c: string) => ep.categories?.includes(c))
          );
          setRelatedEpisodes(filtered.slice(0, 4));
        }
      }
    };

    load();
  }, [params.id]);

  const sendListenItem = useCallback(async (item: ListenQueueItem): Promise<boolean> => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) return false;
      const res = await fetch('/api/metrics/listen', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          episode_id: item.episode_id,
          client: 'web',
          language: item.language,
          duration_seconds: item.duration_seconds,
          completed: item.completed,
          session_id: item.session_id,
        }),
      });
      return res.ok;
    } catch {
      return false;
    }
  }, []);

  useEffect(() => {
    const onOnline = () => {
      isOnlineRef.current = true;
      processQueueFlush(sendListenItem);
    };
    const onOffline = () => { isOnlineRef.current = false; };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    isOnlineRef.current = navigator.onLine;
    const interval = setInterval(() => {
      if (isOnlineRef.current) processQueueFlush(sendListenItem);
    }, 30000);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      clearInterval(interval);
    };
  }, [sendListenItem]);

  const postListen = async (payload: { duration_seconds?: number; completed?: boolean }) => {
    const { data: { session } } = await supabase.auth.getSession();
    const token = session?.access_token;
    if (!token) return;
    const item = {
      episode_id: params.id,
      session_id: sessionIdRef.current || generateUUID(),
      duration_seconds: Math.max(0, Math.round(payload.duration_seconds || 0)),
      completed: !!payload.completed,
      language: language,
    };
    if (!sessionIdRef.current) {
      sessionIdRef.current = item.session_id;
    }
    if (!isOnlineRef.current) {
      addToQueue(item);
      return;
    }
    const ok = await sendListenItem({ ...item, id: '', attempt: 0, next_retry_at: Date.now() });
    if (!ok) {
      addToQueue(item);
    }
  };

  const handleAudioPlay = async () => {
    isPlayingRef.current = true;
    const el = audioRef.current;
    lastTimeRef.current = el ? el.currentTime : 0;
    // Generate new session for each distinct play start
    sessionIdRef.current = generateUUID();
    // mark a start event (0 sec) to count a listen start
    await postListen({ duration_seconds: 0, completed: false });
  };

  const handleAudioPause = async () => {
    if (!isPlayingRef.current) return;
    isPlayingRef.current = false;
    if (accRef.current > 0) {
      const toSend = accRef.current;
      accRef.current = 0;
      await postListen({ duration_seconds: toSend, completed: false });
    }
  };

  const handleAudioEnded = async () => {
    const el = audioRef.current;
    const remaining = accRef.current;
    accRef.current = 0;
    if (remaining > 0) {
      await postListen({ duration_seconds: remaining, completed: false });
    }
    await postListen({ duration_seconds: Math.round(el?.duration || el?.currentTime || 0), completed: true });
    isPlayingRef.current = false;
    await saveProgress(el?.currentTime || 0, el?.duration || 0, true);
  };

  const handleTimeUpdate = async () => {
    const el = audioRef.current;
    if (!isPlayingRef.current || !el) return;
    const now = el.currentTime;
    const delta = Math.max(0, now - lastTimeRef.current);
    lastTimeRef.current = now;
    accRef.current += delta;
    if (accRef.current >= 15) {
      const toSend = accRef.current;
      accRef.current = 0;
      await postListen({ duration_seconds: toSend, completed: false });
    }
    progressSaveRef.current += delta;
    if (progressSaveRef.current >= 10) {
      progressSaveRef.current = 0;
      await saveProgress(el.currentTime, el.duration || 0, false);
    }
  };

  const handleListenNow = async () => {
    setUpgradeRequired(null);
    setLoadingStream(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const headers: Record<string, string> = {};
      if (session?.access_token) headers['Authorization'] = `Bearer ${session.access_token}`;
      const res = await fetch(`/api/stream/episode/${params.id}`, { headers });
      const data = await res.json().catch(() => ({}));
      if (res.status === 402) {
        setUpgradeRequired({ user_tier_rank: data.user_tier_rank ?? 0, content_tier_rank: data.content_tier_rank ?? 0 });
        setLoadingStream(false);
        return;
      }
      if (!res.ok || !data?.url) {
        setLoadingStream(false);
        return;
      }
      setStreamUrl(data.url);
      setLoadingStream(false);
    } catch {
      setLoadingStream(false);
    }
  };

  useEffect(() => {
    if (streamUrl && audioRef.current) {
      audioRef.current.src = streamUrl;
      try { audioRef.current.play(); } catch {}
    }
  }, [streamUrl]);

  const saveProgress = async (position: number, dur: number, completed: boolean) => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) return;
      await fetch('/api/progress', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          episode_id: params.id,
          podcast_id: episode?.podcast_id || null,
          position_seconds: position,
          duration_seconds: dur,
          completed,
        }),
      });
    } catch {}
  };

  const progressSaveRef = useRef<number>(0);

  const formatDuration = (seconds: number | null) => {
    if (!seconds) return '';
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  if (loading) {
    return (
      <div className="container py-12 md:py-16">
        <div className="max-w-4xl mx-auto">
          <div className="h-8 w-48 bg-white/5 rounded mb-4 animate-pulse" />
          <div className="grid md:grid-cols-[300px_1fr] gap-8">
            <div className="aspect-square rounded-xl bg-white/5 animate-pulse" />
            <div className="space-y-4">
              <div className="h-6 w-3/4 bg-white/5 rounded animate-pulse" />
              <div className="h-4 w-1/2 bg-white/5 rounded animate-pulse" />
              <div className="h-20 w-full bg-white/5 rounded animate-pulse" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (error || !episode) {
    return (
      <div className="container py-12 md:py-16">
        <div className="max-w-4xl mx-auto text-center">
          <h1 className="text-2xl font-bold mb-4">{t('common.error', language)}</h1>
          <p className="text-muted mb-6">{t('episodes.notFound', language)}</p>
          <Link href="/podcasts" className="inline-block px-6 py-2.5 rounded-lg bg-primary text-black font-semibold hover:opacity-90 transition">
            {t('episodes.backToPodcast', language)}
          </Link>
        </div>
      </div>
    );
  }

  const title = (language === 'rw' ? episode.title_rw : episode.title_en) || episode.title_en || episode.title_rw || t('episodes.untitled', language);
  const description = (language === 'rw' ? episode.description_rw : episode.description_en) || episode.description_en || episode.description_rw || '';
  const podcastTitle = episode.podcasts ? ((language === 'rw' ? episode.podcasts.title_rw : episode.podcasts.title_en) || episode.podcasts.title_en || episode.podcasts.title_rw) : null;
  const epUpcoming = isUpcoming(episode.status, episode.scheduled_at);
  const podUpcoming = isUpcoming(episode.podcasts?.status, episode.podcasts?.scheduled_at);
  const epLocked = !isReleased(episode.status, episode.scheduled_at) || !isReleased(episode.podcasts?.status ?? 'published', episode.podcasts?.scheduled_at);
  const shareUrl = typeof window !== 'undefined' ? window.location.href : '';

  return (
    <>
      <Head>
        <title>{title} | Nova Podcast</title>
        <meta name="description" content={description || `Listen to ${title} on Nova Podcast`} />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={description || `Listen to ${title} on Nova Podcast`} />
        <meta property="og:image" content={episode.cover_image_url || 'https://nova.co.rw/hero-placeholder.png'} />
        <meta property="og:url" content={shareUrl} />
        <meta property="og:type" content="music.song" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={title} />
        <meta name="twitter:description" content={description || `Listen to ${title} on Nova Podcast`} />
        <meta name="twitter:image" content={episode.cover_image_url || 'https://nova.co.rw/hero-placeholder.png'} />
        <link rel="canonical" href={shareUrl} />
      </Head>
      <div className="container py-12 md:py-16">
        <div className="max-w-4xl mx-auto">
          <Link href={episode.podcast_id ? `/podcasts/${episode.podcast_id}` : '/podcasts'} className="inline-flex items-center text-sm text-muted hover:text-white mb-6 transition">
            ← {t('episodes.backToPodcast', language)}
          </Link>

        <div className="grid md:grid-cols-[300px_1fr] gap-8">
          <div className="relative aspect-square rounded-xl bg-black/40 overflow-hidden ring-1 ring-white/5">
            <Image
              src={episode.cover_image_url ?? '/hero-placeholder.png'}
              alt={title}
              fill
              sizes="(max-width: 768px) 100vw, 300px"
              className="object-cover"
            />
          </div>

          <div>
            {podcastTitle && <div className="text-sm text-primary font-semibold mb-2">{podcastTitle}</div>}
            <h1 className="text-3xl md:text-4xl font-bold mb-3">{title}</h1>
            
            <div className="flex items-center gap-4 text-sm text-muted mb-6">
              <AccessBadge
                status={epUpcoming ? episode.status : podUpcoming ? episode.podcasts?.status : 'published'}
                scheduledAt={epUpcoming ? episode.scheduled_at : podUpcoming ? episode.podcasts?.scheduled_at : null}
                contentTierRank={contentTierRank}
                userTierRank={userTierRank}
                language={language}
              />
              {episode.duration_seconds && <span>{formatDuration(episode.duration_seconds)}</span>}
              {episode.published_at && <span>•</span>}
              {episode.published_at && <span>{new Date(episode.published_at).toLocaleDateString()}</span>}
            </div>

            {description && (
              <div className="prose prose-invert max-w-none mb-6">
                <p className="text-muted whitespace-pre-wrap">{description}</p>
              </div>
            )}

            <div className="flex flex-wrap gap-3">
              <button onClick={() => !epLocked && handleListenNow()} disabled={epLocked} className={`flex items-center gap-2 px-6 py-3 rounded-lg font-semibold transition ${epLocked ? 'bg-white/10 text-muted cursor-not-allowed' : 'bg-primary text-black hover:opacity-90'}`}>
                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
                {t('episodes.listenNow', language)}
              </button>
              <FavoriteButton episodeId={params.id} variant="full" />
              <ShareButton episodeId={params.id} podcastId={episode.podcast_id || undefined} title={title} variant="full" />
            </div>

            {loadingStream && (
              <div className="mt-3 text-sm text-muted">{t('episodes.preparingStream', language)}</div>
            )}

            {upgradeRequired && (
              <div className="mt-4 p-4 rounded-lg bg-primary/10 border border-primary/20 text-sm">
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                  <div className="text-white/90">
                    {t('episodes.upgradeRequired', language)}
                  </div>
                  {(() => {
                    const rank = upgradeRequired?.content_tier_rank ?? 1;
                    const plan = rank >= 3 ? 'Premium' : rank === 2 ? 'Pro' : 'Basic';
                    const href = `/pricing?recommend=${encodeURIComponent(plan)}`;
                    return (
                      <Link
                        href={href}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-black font-semibold hover:opacity-90 transition"
                      >
                        {language === 'rw' ? `Hindura ku ${plan}` : `Upgrade to ${plan}`}
                      </Link>
                    );
                  })()}
                </div>
              </div>
            )}

            {streamUrl && (
              <audio
                ref={audioRef}
                src={streamUrl}
                controls
                className={'w-full mt-4'}
                onPlay={handleAudioPlay}
                onPause={handleAudioPause}
                onEnded={handleAudioEnded}
                onTimeUpdate={handleTimeUpdate}
                onLoadedMetadata={onLoadedMetadataResume}
              />
            )}

            {(episode.categories && episode.categories.length > 0) && (
              <div className="mt-4 flex gap-2 flex-wrap">
                {episode.categories.map((cat) => (
                  <span key={cat} className="px-2 py-0.5 rounded-full bg-white/5 text-xs text-muted">{cat}</span>
                ))}
              </div>
            )}

          </div>
        </div>

        {relatedEpisodes.length > 0 && (
          <div className="mt-12">
            <h2 className="text-2xl font-bold mb-6">{t('episodes.relatedEpisodes', language)}</h2>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-5">
              {relatedEpisodes.map((ep) => (
                <Link key={ep.id} href={`/episodes/${ep.id}`} className="bg-[var(--surface)] rounded-xl p-3 ring-1 ring-white/5 hover:ring-white/20 transition">
                  <div className="relative aspect-[4/3] rounded-lg bg-black/40 overflow-hidden">
                    <Image
                      src={ep.cover_image_url ?? '/hero-placeholder.png'}
                      alt={ep.title_en ?? ep.title_rw ?? 'Episode'}
                      fill
                      sizes="(max-width: 768px) 50vw, 25vw"
                      className="object-cover"
                    />
                  </div>
                  <div className="mt-3 text-xs text-muted">{t('episodes.episode', language)}</div>
                  <div className="text-white font-semibold line-clamp-2">{(language === 'rw' ? ep.title_rw : ep.title_en) ?? ep.title_en ?? ep.title_rw ?? t('episodes.untitled', language)}</div>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
    </>
  );
}
