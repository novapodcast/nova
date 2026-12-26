"use client";
import { useEffect, useState, useRef } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { supabase } from '@/lib/supabaseClient';
import { fetchPublicPodcastByIdOrSlug, PODCAST_CARD_COLUMNS } from '@/lib/data/podcasts';
import { useLanguage } from '@/contexts/LanguageContext';
import { t } from '@/lib/i18n';
import FollowButton from '@/components/FollowButton';
import ShareButton from '@/components/ShareButton';
import FavoriteButton from '@/components/FavoriteButton';
import AccessBadge from '@/components/AccessBadge';
import { isReleased, isUpcoming } from '@/lib/release';
import { useReleaseRerender } from '@/lib/useReleaseRerender';
import { fetchUserTierRank, fetchEpisodesTierRanks } from '@/lib/entitlements';
import { useResumePlayback } from '@/lib/useResumePlayback';

interface Podcast {
  id: string;
  title_en: string | null;
  title_rw: string | null;
  description_en: string | null;
  description_rw: string | null;
  cover_image_url: string | null;
  speaker_name: string | null;
  total_episodes: number | null;
  total_listeners: number | null;
  updated_at: string | null;
  access_tier?: { rank: number } | null;
  status?: string | null;
  scheduled_at?: string | null;
}

interface Episode {
  id: string;
  title_en: string | null;
  title_rw: string | null;
  description_en: string | null;
  description_rw: string | null;
  cover_image_url: string | null;
  audio_url: string | null;
  duration_seconds: number | null;
  published_at: string | null;
  episode_number: number | null;
  categories: string[] | null;
  status?: string | null;
  scheduled_at?: string | null;
}

export default function PodcastDetailPage({ params }: { params: { id: string } }) {
  const { language } = useLanguage();
  const [podcast, setPodcast] = useState<Podcast | null>(null);
  const [episodes, setEpisodes] = useState<Episode[]>([]);
  const [episodeTierRanks, setEpisodeTierRanks] = useState<Record<string, number>>({});
  const [userTierRank, setUserTierRank] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  useReleaseRerender([podcast?.scheduled_at, ...episodes.map((e) => e.scheduled_at)]);
  
  // In-page audio player state
  const [currentEpisode, setCurrentEpisode] = useState<Episode | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const audioRef = useRef<HTMLAudioElement>(null);
  const { onLoadedMetadata: onLoadedMetadataResume } = useResumePlayback(currentEpisode?.id);

  useEffect(() => {
    const load = async () => {
      const { data: pod, error: podError } = await fetchPublicPodcastByIdOrSlug(params.id, supabase, PODCAST_CARD_COLUMNS);

      if (podError || !pod) {
        setError(true);
        setLoading(false);
        return;
      }
      setPodcast(pod as unknown as Podcast);

      fetchUserTierRank().then(setUserTierRank).catch(() => {});

      // Fetch episodes in chronological order (oldest first)
      const { data: eps } = await supabase
        .from('episodes')
        .select('id, title_en, title_rw, description_en, description_rw, cover_image_url, audio_url, duration_seconds, published_at, episode_number, categories, status, scheduled_at')
        .eq('podcast_id', (pod as any).id)
        .in('status', ['published', 'scheduled'])
        .order('published_at', { ascending: true });

      if (eps) {
        setEpisodes(eps as Episode[]);
        fetchEpisodesTierRanks(eps.map((e) => e.id)).then(setEpisodeTierRanks).catch(() => {});
      }
      setLoading(false);
    };
    load();
  }, [params.id]);

  // Audio player handlers
  const [streamUrl, setStreamUrl] = useState<string | null>(null);
  const [upgradeRequired, setUpgradeRequired] = useState<{ content_tier_rank: number; user_tier_rank: number } | null>(null);
  const [loadingStream, setLoadingStream] = useState(false);

  const trackPlaybackEvent = async (eventType: string, extra?: Record<string, any>) => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (session?.access_token) {
        headers['Authorization'] = `Bearer ${session.access_token}`;
      }
      await fetch('/api/analytics/playback', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          episode_id: currentEpisode?.id || null,
          podcast_id: podcast?.id || null,
          event_type: eventType,
          ...extra,
        }),
      });
    } catch {}
  };

  const playEpisode = async (episode: Episode) => {
    if (currentEpisode?.id === episode.id) {
      // Toggle play/pause for current episode
      if (isPlaying) {
        audioRef.current?.pause();
      } else {
        audioRef.current?.play();
      }
      setIsPlaying(!isPlaying);
    } else {
      // Play new episode - fetch signed URL
      setUpgradeRequired(null);
      setLoadingStream(true);
      setCurrentEpisode(episode);
      setIsPlaying(true);
      setProgress(0);

      try {
        const { data: { session } } = await supabase.auth.getSession();
        const headers: Record<string, string> = {};
        if (session?.access_token) {
          headers['Authorization'] = `Bearer ${session.access_token}`;
        }

        const res = await fetch(`/api/stream/episode/${episode.id}`, { headers });
        const data = await res.json();

        if (res.status === 402) {
          // Upgrade required
          setUpgradeRequired({
            content_tier_rank: data.content_tier_rank,
            user_tier_rank: data.user_tier_rank,
          });
          trackPlaybackEvent('plan_gate_hit', {
            plan_gate_hit: true,
            upgrade_prompt_shown: true,
            user_tier_rank: data.user_tier_rank,
            content_tier_rank: data.content_tier_rank,
          });
          setIsPlaying(false);
          setLoadingStream(false);
          return;
        }

        if (!res.ok || !data.url) {
          setIsPlaying(false);
          setLoadingStream(false);
          return;
        }

        setStreamUrl(data.url);
        setLoadingStream(false);
      } catch {
        setIsPlaying(false);
        setLoadingStream(false);
      }
    }
  };

  useEffect(() => {
    if (streamUrl && audioRef.current) {
      audioRef.current.src = streamUrl;
      audioRef.current.play().catch(() => setIsPlaying(false));
    }
  }, [streamUrl]);

  const handleTimeUpdate = () => {
    if (audioRef.current) {
      setProgress(audioRef.current.currentTime);
      setDuration(audioRef.current.duration || 0);
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const time = parseFloat(e.target.value);
    if (audioRef.current) {
      audioRef.current.currentTime = time;
      setProgress(time);
    }
  };

  const skipForward = () => {
    if (audioRef.current) {
      audioRef.current.currentTime = Math.min(audioRef.current.currentTime + 15, duration);
    }
  };

  const skipBackward = () => {
    if (audioRef.current) {
      audioRef.current.currentTime = Math.max(audioRef.current.currentTime - 15, 0);
    }
  };

  const formatDuration = (seconds: number | null) => {
    if (!seconds) return '';
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const formatCount = (value: number | null | undefined) => {
    if (!value) return '0';
    return new Intl.NumberFormat(language === 'rw' ? 'en-GB' : 'en-US').format(value);
  };

  const formatTimeAgo = (dateStr: string | null) => {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    if (Number.isNaN(date.getTime())) return '';
    const diffMs = Math.max(0, Date.now() - date.getTime());
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);
    const isRw = language === 'rw';

    if (diffMins < 1) return isRw ? 'nonaha' : 'just now';
    if (diffHours < 1) {
      return isRw
        ? `hashize ${diffMins === 1 ? 'umunota' : 'iminota'} ${diffMins}`
        : `${diffMins} minute${diffMins > 1 ? 's' : ''} ago`;
    }
    if (diffDays < 1) {
      return isRw
        ? `hashize ${diffHours === 1 ? 'isaha' : 'amasaha'} ${diffHours}`
        : `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;
    }
    if (diffDays === 1) return isRw ? 'hashize umunsi 1' : 'Yesterday';
    if (diffDays < 7) return isRw ? `hashize iminsi ${diffDays}` : `${diffDays} days ago`;
    if (diffDays < 30) {
      const weeks = Math.floor(diffDays / 7);
      return isRw
        ? `hashize ${weeks === 1 ? 'icyumweru' : 'ibyumweru'} ${weeks}`
        : `${weeks} week${weeks > 1 ? 's' : ''} ago`;
    }
    if (diffDays < 365) {
      const months = Math.floor(diffDays / 30);
      return isRw
        ? `hashize ${months === 1 ? 'ukwezi' : 'amezi'} ${months}`
        : `${months} month${months > 1 ? 's' : ''} ago`;
    }
    const years = Math.floor(diffDays / 365);
    if (isRw) {
      return `hashize ${years === 1 ? 'umwaka' : 'imyaka'} ${years}`;
    }
    return `${years} year${years > 1 ? 's' : ''} ago`;
  };

  const formatPlayerTime = (seconds: number) => {
    if (!seconds || isNaN(seconds)) return '0:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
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

  if (error || !podcast) {
    return (
      <div className="container py-12 md:py-16">
        <div className="max-w-4xl mx-auto text-center">
          <h1 className="text-2xl font-bold mb-4">{t('podcasts.notFound', language)}</h1>
          <Link href="/podcasts" className="inline-block px-6 py-2.5 rounded-lg bg-primary text-black font-semibold hover:opacity-90 transition">
            {t('podcasts.backToPodcasts', language)}
          </Link>
        </div>
      </div>
    );
  }

  const title = (language === 'rw' ? podcast.title_rw : podcast.title_en) || podcast.title_en || podcast.title_rw || t('common.untitled', language);
  const description = (language === 'rw' ? podcast.description_rw : podcast.description_en) || '';

  return (
    <div className="container py-12 md:py-16">
      <div className="max-w-4xl mx-auto">
        <Link href="/podcasts" className="inline-flex items-center text-sm text-muted hover:text-white mb-6 transition">
          ← {t('podcasts.backToPodcasts', language)}
        </Link>

        <div className="grid md:grid-cols-[300px_1fr] gap-8 mb-10">
          <div className="relative aspect-square rounded-xl bg-black/40 overflow-hidden ring-1 ring-white/5">
            {podcast.cover_image_url ? (
              <Image
                src={podcast.cover_image_url}
                alt={title}
                fill
                sizes="(max-width: 768px) 100vw, 300px"
                className="object-cover"
              />
            ) : (
              <div className="h-full flex items-center justify-center text-muted">{t('podcasts.coverComingSoon', language)}</div>
            )}
          </div>

          <div>
            <h1 className="text-3xl md:text-4xl font-bold mb-2">{title}</h1>
            {podcast.speaker_name && (
              <div className="text-primary font-semibold mb-4">{podcast.speaker_name}</div>
            )}

            {/* Podcast statistics */}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm mb-5">
              <AccessBadge
                status={podcast.status}
                scheduledAt={podcast.scheduled_at}
                contentTierRank={podcast.access_tier?.rank ?? 0}
                userTierRank={userTierRank}
                language={language}
              />
              <div className="flex items-center gap-2">
                <svg className="w-4 h-4 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                </svg>
                <span className="text-white font-medium">{episodes.length}</span>
                <span className="text-muted">{t('podcasts.episodesCount', language)}</span>
              </div>
              {(podcast.total_listeners ?? 0) > 0 && (
                <div className="flex items-center gap-2">
                  <svg className="w-4 h-4 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                  </svg>
                  <span className="text-white font-medium">{formatCount(podcast.total_listeners)}</span>
                  <span className="text-muted">{t('podcasts.plays', language)}</span>
                </div>
              )}
              {podcast.updated_at && (
                <div className="flex items-center gap-2 text-muted">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <span>{t('podcasts.updated', language)} {formatTimeAgo(podcast.updated_at)}</span>
                </div>
              )}
            </div>
            
            {description && (
              <p className="text-muted leading-relaxed whitespace-pre-wrap mb-5">{description}</p>
            )}
            
            {/* Action buttons */}
            <div className="flex items-center gap-3">
              <FollowButton podcastId={podcast.id} />
              <ShareButton podcastId={podcast.id} title={title} variant="full" />
            </div>
          </div>
        </div>

        <div>
          <h2 className="text-2xl font-bold mb-6">
            {t('podcasts.episodes', language)}
          </h2>

          {episodes.length === 0 && (
            <div className="text-center py-12 bg-[var(--surface)] rounded-xl ring-1 ring-white/5">
              <div className="text-4xl mb-3">🎙️</div>
              <p className="text-muted">
                {t('podcasts.noEpisodes', language)}
              </p>
            </div>
          )}

          {episodes.length > 0 && (
            <div className="space-y-2">
              {episodes.map((ep, idx) => {
                const epTitle = (language === 'rw' ? ep.title_rw : ep.title_en) || ep.title_en || ep.title_rw || t('common.untitled', language);
                const isCurrentEpisode = currentEpisode?.id === ep.id;
                const episodeNum = ep.episode_number ?? idx + 1;
                const epUpcoming = isUpcoming(ep.status, ep.scheduled_at);
                const podUpcoming = isUpcoming(podcast.status, podcast.scheduled_at);
                const epLocked = !isReleased(ep.status, ep.scheduled_at) || !isReleased(podcast.status, podcast.scheduled_at);
                const canPlay = !!ep.audio_url && !epLocked;

                return (
                  <div
                    key={ep.id}
                    className={`flex items-center gap-3 rounded-xl p-3 ring-1 transition-all ${
                      isCurrentEpisode 
                        ? 'bg-primary/10 ring-primary/30' 
                        : 'bg-[var(--surface)] ring-white/5 hover:ring-white/15'
                    }`}
                  >
                    {/* Artwork thumbnail */}
                    <div className="relative w-14 h-14 rounded-lg overflow-hidden flex-shrink-0 bg-black/40 ring-1 ring-white/10">
                      {ep.cover_image_url || podcast.cover_image_url ? (
                        <Image
                          src={ep.cover_image_url || podcast.cover_image_url || ''}
                          alt=""
                          fill
                          sizes="56px"
                          className="object-cover"
                        />
                      ) : null}
                    </div>

                    {/* Play button */}
                    <button
                      onClick={() => canPlay && playEpisode(ep)}
                      disabled={!canPlay}
                      className={`relative w-12 h-12 rounded-full flex-shrink-0 flex items-center justify-center transition-all ${
                        canPlay 
                          ? isCurrentEpisode && isPlaying
                            ? 'bg-primary text-black'
                            : 'bg-white/10 hover:bg-primary hover:text-black text-white'
                          : 'bg-white/5 text-muted cursor-not-allowed'
                      }`}
                    >
                      {isCurrentEpisode && isPlaying ? (
                        <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                          <path d="M6 4h4v16H6V4zm8 0h4v16h-4V4z" />
                        </svg>
                      ) : (
                        <svg className="w-5 h-5 ml-0.5" fill="currentColor" viewBox="0 0 24 24">
                          <path d="M8 5v14l11-7z" />
                        </svg>
                      )}
                    </button>

                    {/* Episode info */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-0.5">
                        <span className="text-xs font-medium text-primary">
                          {t('podcasts.episodeNumber', language, { num: episodeNum })}
                        </span>
                        <AccessBadge
                          status={epUpcoming ? ep.status : podUpcoming ? podcast.status : 'published'}
                          scheduledAt={epUpcoming ? ep.scheduled_at : podUpcoming ? podcast.scheduled_at : null}
                          contentTierRank={episodeTierRanks[ep.id] ?? 0}
                          userTierRank={userTierRank}
                          language={language}
                        />
                        {ep.published_at && (
                          <>
                            <span className="text-muted">•</span>
                            <span className="text-xs text-muted">
                              {new Date(ep.published_at).toLocaleDateString(language === 'rw' ? 'en-GB' : 'en-US', {
                                year: 'numeric',
                                month: 'short',
                                day: 'numeric'
                              })}
                            </span>
                            {ep.duration_seconds != null && (
                              <>
                                <span className="text-muted">•</span>
                                <span className="text-xs text-muted">{formatDuration(ep.duration_seconds)}</span>
                              </>
                            )}
                          </>
                        )}
                      </div>
                      <h3 className={`font-semibold line-clamp-1 ${isCurrentEpisode ? 'text-primary' : 'text-white'}`}>
                        {epTitle}
                      </h3>
                      {!ep.audio_url && (
                        <p className="text-xs text-amber-500/80 mt-0.5">{t('podcasts.comingSoon', language)}</p>
                      )}
                    </div>

                    {/* Link to full episode page */}
                    <Link
                      href={`/episodes/${ep.id}`}
                      className="flex-shrink-0 p-2 rounded-lg text-muted hover:text-white hover:bg-white/5 transition"
                      title={t('podcasts.viewDetails', language)}
                    >
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                      </svg>
                    </Link>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Upgrade prompt overlay */}
      {upgradeRequired && currentEpisode && (
        <div className="fixed bottom-0 left-0 right-0 bg-gradient-to-t from-black via-black/95 to-black/90 backdrop-blur-lg border-t border-primary/30 z-50">
          <div className="container py-6">
            <div className="max-w-2xl mx-auto text-center">
              <div className="w-12 h-12 mx-auto mb-3 rounded-full bg-primary/20 flex items-center justify-center">
                <svg className="w-6 h-6 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
              </div>
              <h3 className="text-lg font-bold text-white mb-2">
                {t('podcasts.requiresHigherPlan', language)}
              </h3>
              <p className="text-sm text-muted mb-4">
                {t('podcasts.upgradePrompt', language)}
              </p>
              <div className="flex gap-3 justify-center">
                {(() => {
                  const rank = upgradeRequired?.content_tier_rank ?? 1;
                  const plan = rank >= 3 ? 'Premium' : rank === 2 ? 'Pro' : 'Basic';
                  const href = `/pricing?recommend=${encodeURIComponent(plan)}`;
                  return (
                    <Link
                      href={href}
                      onClick={() => trackPlaybackEvent('upgrade_clicked', { upgrade_converted: true, recommend: plan })}
                      className="px-6 py-2.5 bg-primary text-black font-semibold rounded-lg hover:opacity-90 transition"
                    >
                      {language === 'rw' ? `Hindura ku ${plan}` : `Upgrade to ${plan}`}
                    </Link>
                  );
                })()}
                <button
                  onClick={() => { setUpgradeRequired(null); setCurrentEpisode(null); }}
                  className="px-6 py-2.5 bg-white/10 text-white rounded-lg hover:bg-white/20 transition"
                >
                  {t('podcasts.browseOtherEpisodes', language)}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Loading stream indicator */}
      {loadingStream && currentEpisode && !upgradeRequired && (
        <div className="fixed bottom-0 left-0 right-0 bg-black/95 backdrop-blur-lg border-t border-white/10 z-50">
          <div className="container py-4">
            <div className="flex items-center gap-3 justify-center">
              <div className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin" />
              <span className="text-sm text-muted">
                {t('podcasts.loadingStream', language)}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Hidden audio element */}
      <audio
        ref={audioRef}
        onTimeUpdate={handleTimeUpdate}
        onEnded={() => setIsPlaying(false)}
        onPause={() => setIsPlaying(false)}
        onPlay={() => setIsPlaying(true)}
        onLoadedMetadata={onLoadedMetadataResume}
      />

      {/* Sticky audio player */}
      {currentEpisode && (
        <div className="fixed bottom-0 left-0 right-0 bg-black/95 backdrop-blur-lg border-t border-white/10 z-50">
          <div className="container py-3">
            <div className="flex items-center gap-4">
              {/* Episode artwork */}
              <div className="relative w-12 h-12 rounded-lg bg-black/40 overflow-hidden flex-shrink-0 ring-1 ring-white/10">
                {currentEpisode.cover_image_url ? (
                  <Image
                    src={currentEpisode.cover_image_url}
                    alt=""
                    fill
                    sizes="48px"
                    className="object-cover"
                  />
                ) : podcast?.cover_image_url ? (
                  <Image
                    src={podcast.cover_image_url}
                    alt=""
                    fill
                    sizes="48px"
                    className="object-cover"
                  />
                ) : null}
              </div>

              {/* Episode info */}
              <div className="flex-1 min-w-0 hidden sm:block">
                <p className="text-sm font-medium text-white truncate">
                  {(language === 'rw' ? currentEpisode.title_rw : currentEpisode.title_en) || currentEpisode.title_en || t('podcasts.nowPlaying', language)}
                </p>
                <p className="text-xs text-muted truncate">{title}</p>
              </div>

              {/* Controls */}
              <div className="flex items-center gap-2">
                <button
                  onClick={skipBackward}
                  className="p-2 text-muted hover:text-white transition"
                  title="-15s"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12.066 11.2a1 1 0 000 1.6l5.334 4A1 1 0 0019 16V8a1 1 0 00-1.6-.8l-5.333 4zM4.066 11.2a1 1 0 000 1.6l5.334 4A1 1 0 0011 16V8a1 1 0 00-1.6-.8l-5.334 4z" />
                  </svg>
                </button>
                
                <button
                  onClick={() => playEpisode(currentEpisode)}
                  className="w-10 h-10 rounded-full bg-primary text-black flex items-center justify-center hover:opacity-90 transition"
                >
                  {isPlaying ? (
                    <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M6 4h4v16H6V4zm8 0h4v16h-4V4z" />
                    </svg>
                  ) : (
                    <svg className="w-5 h-5 ml-0.5" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M8 5v14l11-7z" />
                    </svg>
                  )}
                </button>

                <button
                  onClick={skipForward}
                  className="p-2 text-muted hover:text-white transition"
                  title="+15s"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11.933 12.8a1 1 0 000-1.6L6.6 7.2A1 1 0 005 8v8a1 1 0 001.6.8l5.333-4zM19.933 12.8a1 1 0 000-1.6l-5.333-4A1 1 0 0013 8v8a1 1 0 001.6.8l5.333-4z" />
                  </svg>
                </button>
              </div>

              {/* Progress bar */}
              <div className="flex-1 hidden md:flex items-center gap-3">
                <span className="text-xs text-muted w-10 text-right">{formatPlayerTime(progress)}</span>
                <input
                  type="range"
                  min={0}
                  max={duration || 100}
                  value={progress}
                  onChange={handleSeek}
                  className="flex-1 h-1 bg-white/20 rounded-full appearance-none cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-primary"
                />
                <span className="text-xs text-muted w-10">{formatPlayerTime(duration)}</span>
              </div>

              {/* Close button */}
              <button
                onClick={() => {
                  audioRef.current?.pause();
                  setCurrentEpisode(null);
                  setIsPlaying(false);
                }}
                className="p-2 text-muted hover:text-white transition"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bottom padding when player is visible */}
      {currentEpisode && <div className="h-20" />}
    </div>
  );
}
