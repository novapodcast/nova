"use client";
import { useState, useEffect, useRef } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import AudioWaveform from './AudioWaveform';
import AccessBadge from './AccessBadge';

// Hero slides are real uploaded podcast records (featured public podcasts).
// CarouselSlide/defaultSlides remain only as the empty-state fallback when
// no eligible podcasts exist.
export interface HeroPodcast {
  id: string;
  title_en: string | null;
  title_rw: string | null;
  description_en?: string | null;
  description_rw?: string | null;
  cover_image_url?: string | null;
  speaker_name?: string | null;
  total_episodes?: number | null;
  updated_at?: string | null;
  access_tier?: { rank: number } | null;
  status?: string | null;
  scheduled_at?: string | null;
}

export interface CarouselSlide {
  badge?: string;
  title_en: string;
  title_rw: string;
  subtitle_en?: string | null;
  subtitle_rw?: string | null;
  description_en?: string | null;
  description_rw?: string | null;
  cta_label_en?: string | null;
  cta_label_rw?: string | null;
  cta_url?: string | null;
  background_image_url?: string | null;
  background_color?: string | null;
}

const defaultSlides: CarouselSlide[] = [
  {
    badge: 'INKURU · UBUKIRE',
    title_en: 'Prosperity of the Heart',
    title_rw: 'Ubutunzi bw\'Umutima',
    subtitle_en: 'New Series',
    subtitle_rw: 'Urukurikirane Rushya',
    description_en: 'Discover true wealth that transforms from within',
    description_rw: 'Menya ubutunzi nyakuri buhindura ubuzima uhereye mbere mu mutima',
  },
  {
    badge: 'INKURU · IJURU',
    title_en: 'Heaven\'s Voice',
    title_rw: 'Ijwi ryo mu Ijuru',
    subtitle_en: 'Featured',
    subtitle_rw: 'Byatoranijwe',
    description_en: 'Hear the whispers of divine wisdom in daily life',
    description_rw: 'Kumva ubutumwa budasanzwe bw\'Imana mu buzima bwa buri munsi',
  },
  {
    badge: 'INKURU · URUGO',
    title_en: 'Building Strong Homes',
    title_rw: 'Kubaka Imiryango Ikomeye',
    subtitle_en: 'Family Series',
    subtitle_rw: 'Urukurikirane rw\'Umuryango',
    description_en: 'Foundations for families that last generations',
    description_rw: 'Gushyiraho umusingi w\'imiryango ihamye izabaho ibihe n\'ibihe',
  },
];

function formatUpdated(iso: string | null | undefined, language: string): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString(language === 'rw' ? 'rw-RW' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export default function HeroCarousel({
  language = 'en',
  podcasts,
  userTierRank = 0,
}: {
  language?: string;
  podcasts?: HeroPodcast[] | null;
  userTierRank?: number;
}) {
  const [activeSlide, setActiveSlide] = useState(0);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const hasPodcasts = !!podcasts && podcasts.length > 0;
  const slideCount = hasPodcasts ? podcasts.length : defaultSlides.length;
  const transitionTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Fade out, switch slide, fade in — shared by autoplay and dot navigation.
  // The timeout ref is cleared before re-use and on unmount so no stray
  // callback can fire setState after unmount or double-schedule a switch.
  const transitionTo = (switchSlide: () => void) => {
    setIsTransitioning(true);
    if (transitionTimeout.current) clearTimeout(transitionTimeout.current);
    transitionTimeout.current = setTimeout(() => {
      transitionTimeout.current = null;
      switchSlide();
      setIsTransitioning(false);
    }, 300);
  };

  // Re-arm whenever the slide count changes so the interval always uses the
  // live count rather than a stale mount-time closure.
  useEffect(() => {
    const interval = setInterval(() => {
      transitionTo(() => setActiveSlide((prev) => (prev + 1) % slideCount));
    }, 5000);

    return () => {
      clearInterval(interval);
      if (transitionTimeout.current) clearTimeout(transitionTimeout.current);
    };
  }, [slideCount]);

  const goToSlide = (index: number) => {
    if (index === activeSlide) return;
    transitionTo(() => setActiveSlide(index));
  };

  // Clamp so a shrinking slide list can never index out of bounds.
  const currentPodcast = hasPodcasts ? podcasts[activeSlide % podcasts.length] : null;
  const fallbackSlide = !hasPodcasts ? defaultSlides[activeSlide % defaultSlides.length] : null;

  const podcastTitle = currentPodcast
    ? ((language === 'rw' ? currentPodcast.title_rw : currentPodcast.title_en) ||
       currentPodcast.title_en || currentPodcast.title_rw || 'Untitled')
    : '';
  const podcastDescription = currentPodcast
    ? ((language === 'rw' ? currentPodcast.description_rw : currentPodcast.description_en) ||
       currentPodcast.description_en || currentPodcast.description_rw || '')
    : '';
  const episodesLabel = currentPodcast?.total_episodes
    ? (currentPodcast.total_episodes === 1
        ? (language === 'rw' ? 'Igice 1' : '1 Episode')
        : (language === 'rw' ? `Ibice ${currentPodcast.total_episodes}` : `${currentPodcast.total_episodes} Episodes`))
    : null;
  const updatedLabel = formatUpdated(currentPodcast?.updated_at, language);

  return (
    <div className="relative min-h-[340px] md:min-h-[400px] flex items-center overflow-hidden">
      {/* Background */}
      <div className="absolute inset-0 bg-gradient-to-b from-black via-[#0a0a0a] to-[#0a0a0a]" />

      {/* Glow effect */}
      <div className="absolute inset-0 bg-gradient-radial from-primary/10 via-transparent to-transparent opacity-40" />

      {/* Waveform */}
      <div className="absolute right-[-8%] top-1/2 hidden h-[65%] w-[38%] -translate-y-1/2 overflow-hidden opacity-20 md:block">
        <AudioWaveform className="w-full h-full" />
      </div>

      {/* Content */}
      <div className="container relative z-10 py-14 md:py-16">
        <div className={`transition-all duration-300 ${isTransitioning ? 'opacity-0 transform translate-y-4' : 'opacity-100 transform translate-y-0'}`}>
          {currentPodcast ? (
            /* ---- Uploaded podcast card ---- */
            <div className="flex flex-col md:flex-row md:items-center gap-6 md:gap-10 max-w-5xl">
              {/* Cover artwork */}
              <Link
                href={`/podcasts/${currentPodcast.id}`}
                className="relative shrink-0 w-full max-w-[240px] md:w-52 md:max-w-none aspect-square rounded-2xl overflow-hidden ring-1 ring-white/10 hover:ring-primary/50 transition-all bg-black/40"
                aria-hidden="true"
                tabIndex={-1}
              >
                {currentPodcast.cover_image_url ? (
                  <Image
                    src={currentPodcast.cover_image_url}
                    alt=""
                    fill
                    sizes="(max-width: 768px) 240px, 208px"
                    className="object-cover"
                  />
                ) : (
                  <div className="h-full flex items-center justify-center bg-gradient-to-br from-primary/20 to-primary/5">
                    <span className="text-5xl opacity-50">🎙️</span>
                  </div>
                )}
              </Link>

              {/* Podcast info */}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 mb-3">
                  <AccessBadge
                    status={currentPodcast.status}
                    scheduledAt={currentPodcast.scheduled_at}
                    contentTierRank={currentPodcast.access_tier?.rank ?? 0}
                    userTierRank={userTierRank}
                    language={language === 'rw' ? 'rw' : 'en'}
                  />
                  {episodesLabel && (
                    <span className="text-xs font-semibold text-white/80">{episodesLabel}</span>
                  )}
                  {updatedLabel && (
                    <span className="text-xs text-muted">
                      {language === 'rw' ? `Byaravuguruwe ${updatedLabel}` : `Updated ${updatedLabel}`}
                    </span>
                  )}
                </div>

                <h1 className="text-3xl md:text-5xl font-bold mb-2 leading-tight">{podcastTitle}</h1>

                {currentPodcast.speaker_name && (
                  <p className="text-sm font-medium text-primary/90 mb-3">{currentPodcast.speaker_name}</p>
                )}

                {podcastDescription && (
                  <p className="text-sm md:text-base text-muted mb-6 max-w-xl line-clamp-3">{podcastDescription}</p>
                )}

                <div className="flex gap-3 flex-wrap">
                  <Link
                    href={`/podcasts/${currentPodcast.id}`}
                    className="px-5 py-2.5 rounded-lg bg-primary text-black font-semibold text-sm hover:opacity-90 transition flex items-center gap-2"
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                      <path d="M8 5v14l11-7z" />
                    </svg>
                    {language === 'rw' ? 'Tangira Kumva' : 'Play Now'}
                  </Link>
                  <Link
                    href="/pricing"
                    className="px-5 py-2.5 rounded-lg border border-white/20 text-white font-semibold text-sm hover:bg-white/5 transition"
                  >
                    {language === 'rw' ? 'Reba Byinshi' : 'View Plans'}
                  </Link>
                </div>
              </div>
            </div>
          ) : fallbackSlide ? (
            /* ---- Empty-state fallback (no uploaded podcasts) ---- */
            <div className="max-w-2xl flex items-start gap-4 md:gap-8">
              {fallbackSlide.background_image_url && (
                <Link
                  href={fallbackSlide.cta_url || '/podcasts'}
                  className="relative shrink-0 w-20 h-20 sm:w-28 sm:h-28 md:w-40 md:h-40 rounded-xl overflow-hidden ring-1 ring-white/10 hover:ring-primary/50 transition-all"
                  aria-hidden="true"
                  tabIndex={-1}
                >
                  <Image
                    src={fallbackSlide.background_image_url}
                    alt=""
                    fill
                    sizes="(max-width: 640px) 80px, (max-width: 768px) 112px, 160px"
                    className="object-cover"
                  />
                </Link>
              )}
              <div className="min-w-0 flex-1">
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md bg-white/5 border border-white/10 mb-3">
                  <div className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
                  <span className="text-[10px] font-mono uppercase tracking-wider text-muted">
                    {fallbackSlide.badge}
                  </span>
                </div>
                <div className="text-xs font-mono uppercase tracking-wider text-muted/60 mb-2">
                  {language === 'rw' ? fallbackSlide.subtitle_rw || '' : fallbackSlide.subtitle_en || ''}
                </div>
                <h1 className="text-3xl md:text-5xl font-bold mb-3 leading-tight">
                  {language === 'rw' ? fallbackSlide.title_rw : fallbackSlide.title_en}
                </h1>
                <p className="text-sm md:text-base text-muted mb-6 max-w-lg">
                  {language === 'rw' ? fallbackSlide.description_rw || '' : fallbackSlide.description_en || ''}
                </p>
                <div className="flex gap-3 flex-wrap">
                  <Link
                    href={fallbackSlide.cta_url || '/podcasts'}
                    className="px-5 py-2.5 rounded-lg bg-primary text-black font-semibold text-sm hover:opacity-90 transition flex items-center gap-2"
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                      <path d="M8 5v14l11-7z" />
                    </svg>
                    {language === 'rw' ? (fallbackSlide.cta_label_rw || 'Tangira Kumva') : (fallbackSlide.cta_label_en || 'Play Now')}
                  </Link>
                  <Link
                    href="/pricing"
                    className="px-5 py-2.5 rounded-lg border border-white/20 text-white font-semibold text-sm hover:bg-white/5 transition"
                  >
                    {language === 'rw' ? 'Reba Byinshi' : 'View Plans'}
                  </Link>
                </div>
              </div>
            </div>
          ) : null}
        </div>

        {/* Dots */}
        <div className="flex gap-2 mt-8">
          {Array.from({ length: slideCount }).map((_, index) => (
            <button
              key={index}
              onClick={() => goToSlide(index)}
              className={`h-1 rounded-full transition-all ${
                index === activeSlide
                  ? 'w-8 bg-primary'
                  : 'w-5 bg-white/20 hover:bg-white/40'
              }`}
              aria-label={`Go to slide ${index + 1}`}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
