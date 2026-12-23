"use client";
import Link from 'next/link';
import { useLanguage } from '../../contexts/LanguageContext';
import { NOVA_CATEGORIES } from '@/lib/categories';

// Inline icon set (stroke style) — replaces the previous colored-square
// placeholders with real glyphs matching the client's reference layout.
const iconProps = {
  width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none',
  stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};
const icons = {
  sun: ( // IJURU — Heaven
    <svg {...iconProps}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
  ),
  home: ( // URUGO — Home
    <svg {...iconProps}><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V21h14V9.5" /><path d="M9 21v-6h6v6" /></svg>
  ),
  bulb: ( // KWIMENYA — Self-Knowledge
    <svg {...iconProps}><path d="M9 18h6M10 21h4" /><path d="M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.6 1 2.5h6c0-.9.2-1.7 1-2.5A6 6 0 0 0 12 3z" /></svg>
  ),
  users: ( // UBUMANA — Community
    <svg {...iconProps}><circle cx="9" cy="8" r="3.2" /><path d="M3.5 19c.6-3 2.8-4.5 5.5-4.5s4.9 1.5 5.5 4.5" /><circle cx="17" cy="9" r="2.4" /><path d="M16.5 14.7c2.4.2 3.6 1.6 4 4.3" /></svg>
  ),
  child: ( // KURERA — Parenting
    <svg {...iconProps}><circle cx="9" cy="7.5" r="3" /><path d="M4 20c.5-3.2 2.5-5 5-5 .6 0 1.2.1 1.8.3" /><circle cx="16.5" cy="12.5" r="2.2" /><path d="M13.5 20c.4-2.6 1.5-3.7 3-3.7s2.6 1.1 3 3.7" /></svg>
  ),
  heart: ( // URUKUNDO — Love
    <svg {...iconProps}><path d="M12 20.5s-8-4.8-8-10a4.5 4.5 0 0 1 8-2.8 4.5 4.5 0 0 1 8 2.8c0 5.2-8 10-8 10z" /></svg>
  ),
  coin: ( // UBUKIRE — Prosperity
    <svg {...iconProps}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5v9M15.5 9.8c-.6-1-1.9-1.5-3.5-1.5-1.9 0-3.1.9-3.1 2.2 0 2.9 6.9 1.4 6.9 4.3 0 1.3-1.4 2.2-3.4 2.2-1.7 0-3-.6-3.6-1.6" /></svg>
  ),
  book: (
    <svg {...iconProps}><path d="M4 19V5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zm0 0a2 2 0 0 0 2 2h13" /><path d="M9 7.5h6" /></svg>
  ),
  sprout: (
    <svg {...iconProps}><path d="M12 21v-8" /><path d="M12 13c0-4.4 3-8 8-8 0 4.4-3 8-8 8z" /><path d="M12 13c0-3-2.2-5.5-6-5.5 0 3 2.2 5.5 6 5.5z" /></svg>
  ),
  person: (
    <svg {...iconProps}><circle cx="12" cy="8" r="3.4" /><path d="M5.5 20c.8-3.6 3.3-5.5 6.5-5.5s5.7 1.9 6.5 5.5" /></svg>
  ),
  whatsapp: (
    <svg {...iconProps}><path d="M20.5 11.9a8.5 8.5 0 0 1-12.6 7.4L3.5 20.5l1.3-4.2a8.5 8.5 0 1 1 15.7-4.4z" /><path d="M8.8 8.3c-.3.8-.1 2.1.9 3.6 1.1 1.7 2.6 2.7 4.4 3.3.7.2 1.4 0 1.8-.5.3-.4.4-1 .2-1.3l-1.9-.9c-.3-.2-.7-.1-.9.2l-.4.6c-.2.2-.5.3-.8.1-1.2-.6-2-1.4-2.6-2.6-.1-.3 0-.6.2-.8l.5-.5c.3-.3.4-.7.2-1l-.9-1.9c-.4-.6-1.5-.3-1.7 1.2z" fill="currentColor" stroke="none" /></svg>
  ),
};

export default function AboutPage() {
  const { language } = useLanguage();

  const categoryIcons = [icons.sun, icons.home, icons.bulb, icons.users, icons.child, icons.heart, icons.coin];
  const categories = NOVA_CATEGORIES.map((c, i) => ({ ...c, icon: categoryIcons[i] }));

  const values = [
    {
      name_en: 'Truth', name_rw: 'Ukuri', icon: icons.book,
      desc_en: 'We speak the truth of God\'s Word into everyday life.',
      desc_rw: 'Turavuga ukuri kw\'Ijambo ry\'Imana mu buzima bwa buri munsi.',
    },
    {
      name_en: 'Love', name_rw: 'Urukundo', icon: icons.heart,
      desc_en: 'We believe love is the most powerful force for transformation.',
      desc_rw: 'Turemera ko urukundo ari imbaraga zikomeye zo guhindura.',
    },
    {
      name_en: 'Growth', name_rw: 'Gukura', icon: icons.sprout,
      desc_en: 'We help people grow in spirit, mind, and relationships.',
      desc_rw: 'Turafasha abantu gukura mu mwuka, ubwenge, n\'imibanire.',
    },
  ];

  return (
    <div className="container py-10 md:py-14">
      <div className="grid lg:grid-cols-2 gap-10 lg:gap-16 items-start">

        {/* Left — intro */}
        <div>
          <div className="text-xs font-mono uppercase tracking-widest text-primary mb-4">
            {language === 'rw' ? 'IBYEREKEYE NOVA' : 'ABOUT NOVA'}
          </div>
          <h1 className="text-4xl md:text-5xl font-extrabold leading-tight mb-5">
            {language === 'rw'
              ? <>Ibisubizo <span className="text-primary">1000</span> By&apos;Ubuntu</>
              : <>The <span className="text-primary">1000</span> Free Solutions</>}
          </h1>
          <p className="text-lg md:text-xl font-semibold text-white leading-snug mb-4 max-w-lg">
            {language === 'rw'
              ? 'Audio ishingiye kuri Kristo ku muntu wose, ivuga mu rurimi rwawe.'
              : 'A Real Christ-Centered Audio Platform.'}
          </p>
          <p className="text-sm text-muted/80 leading-relaxed mb-5 max-w-lg">
            {language === 'rw'
              ? 'Binyuze mu nkuru n\'inyigisho biteguwe neza mu byiciro birindwi by\'ubuzima, Nova yita ku muntu wese: umwuka, ibitekerezo, umuryango, imibanire n\'intego y\'ubuzima.'
              : 'Nova shares carefully crafted stories and teachings that bring the hope of Christ into everyday life. Across seven areas of life, we address the things that matter most, from your spirit and mind to your home, relationships and God-given purpose.'}
          </p>
          <p className="text-primary font-semibold text-base mb-7">
            Listen freely. Find direction. Grow.
          </p>

          {/* Contact — supplied by the client in the reference layout */}
          <div className="space-y-2.5 text-sm">
            <div className="flex items-center gap-2.5 text-muted">
              <span className="text-primary">{icons.person}</span>
              <span>
                <span className="text-muted/70">{language === 'rw' ? 'Washinze:' : 'Founder:'}</span>{' '}
                <span className="text-white font-medium">Ithiel UWIZERA</span>
              </span>
            </div>
            <a
              href="https://wa.me/250789349379"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2.5 text-muted hover:text-white transition group w-fit"
            >
              <span className="text-primary">{icons.whatsapp}</span>
              <span>
                <span className="text-muted/70">WhatsApp:</span>{' '}
                <span className="text-white font-medium group-hover:text-primary transition">+250 789 349 379</span>
              </span>
            </a>
          </div>
        </div>

        {/* Right — categories + values */}
        <div>
          <div className="text-xs font-mono uppercase tracking-widest text-primary mb-4">
            {language === 'rw' ? 'IBYICIRO BIRINDWI' : 'SEVEN CATEGORIES'}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {categories.map((cat) => (
              <Link
                key={cat.slug}
                href={`/categories/${cat.slug}`}
                title={language === 'rw' ? cat.desc_rw : cat.desc_en}
                className="rounded-xl p-3.5 border border-white/5 bg-white/[0.02] hover:bg-white/5 hover:border-white/15 transition group"
              >
                <div
                  className="w-9 h-9 rounded-lg mb-2.5 flex items-center justify-center transition-transform group-hover:scale-110"
                  style={{ backgroundColor: cat.color + '1a', color: cat.color, border: `1px solid ${cat.color}40` }}
                >
                  {cat.icon}
                </div>
                <div className="text-sm font-bold leading-tight">{cat.name_rw}</div>
                <div className="text-[11px] text-muted leading-tight mt-0.5">{cat.name_en}</div>
              </Link>
            ))}
          </div>

        </div>
      </div>

      {/* OUR VALUES — full width below the two-column grid; header row
          shares one horizontal line with the hero action buttons */}
      <div className="mt-12">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4 mb-4">
          <div className="flex gap-3 flex-wrap">
            <Link
              href="/episodes"
              className="px-5 py-2.5 rounded-lg bg-primary text-black font-semibold text-sm hover:opacity-90 transition flex items-center gap-2"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
              {language === 'rw' ? 'Tangira Kumva' : 'Start Listening'}
            </Link>
            <Link
              href="/pricing"
              className="px-5 py-2.5 rounded-lg border border-white/20 text-white font-semibold text-sm hover:bg-white/5 transition"
            >
              {language === 'rw' ? 'Reba Ibiciro' : 'View Pricing'}
            </Link>
          </div>
          <div className="text-xs font-mono uppercase tracking-widest text-primary">
            {language === 'rw' ? 'INDANGAGACIRO ZACU' : 'OUR VALUES'}
          </div>
        </div>
        <div className="grid sm:grid-cols-3 gap-4 sm:gap-8 lg:gap-12 max-w-3xl">
          {values.map((v) => (
            <div key={v.name_en} className="flex sm:block items-start gap-3">
              <div className="w-9 h-9 shrink-0 rounded-lg bg-primary/10 border border-primary/30 text-primary flex items-center justify-center sm:mx-auto">
                {v.icon}
              </div>
              <div>
                <div className="text-sm font-bold sm:text-center">
                  {language === 'rw' ? v.name_rw : v.name_en}
                </div>
                <div className="text-xs text-muted leading-snug mt-1">
                  {language === 'rw' ? v.desc_rw : v.desc_en}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
