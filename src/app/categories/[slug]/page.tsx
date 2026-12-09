import type { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import { findNovaCategory, NOVA_CATEGORY_SLUGS, type NovaCategory } from '@/lib/categories';
import { PODCAST_CARD_COLUMNS, selectPublicPodcasts } from '@/lib/data/podcasts';
import { supabase } from '@/lib/supabaseClient';

export const revalidate = 3600;
// Only pre-generated category slugs are served — anything else 404s at the
// router level. (Soft-404 via runtime notFound() would still answer 200.)
export const dynamicParams = false;

interface DbCategory {
  id: string;
  slug: string;
  name_en: string | null;
  name_rw: string | null;
  description_en: string | null;
  description_rw: string | null;
  color: string | null;
}

async function getDbCategory(slug: string): Promise<DbCategory | null> {
  try {
    const { data } = await supabase
      .from('categories')
      .select('id, slug, name_en, name_rw, description_en, description_rw, color')
      .eq('slug', slug)
      .eq('is_active', true)
      .maybeSingle();
    return (data as DbCategory | null) ?? null;
  } catch {
    return null;
  }
}

function mergeCategory(db: DbCategory | null, fallback: NovaCategory | undefined) {
  return {
    id: db?.id ?? null,
    slug: db?.slug ?? fallback?.slug ?? '',
    name_en: db?.name_en || fallback?.name_en || '',
    name_rw: db?.name_rw || fallback?.name_rw || '',
    desc_en: db?.description_en || fallback?.desc_en || '',
    desc_rw: db?.description_rw || fallback?.desc_rw || '',
    color: db?.color || fallback?.color || '#22c55e',
  };
}

// Pre-generate every active category in the database at build time; fall back
// to the seeded seven if the fetch fails so the build always has valid params.
export async function generateStaticParams() {
  try {
    const { data } = await supabase
      .from('categories')
      .select('slug')
      .eq('is_active', true);
    const slugs = (data || []).map((r: any) => r.slug).filter(Boolean);
    if (slugs.length) return slugs.map((slug: string) => ({ slug }));
  } catch {}
  return NOVA_CATEGORY_SLUGS.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const db = await getDbCategory(params.slug);
  const cat = mergeCategory(db, findNovaCategory(params.slug));
  // 404 during metadata resolution — before response streaming starts — so
  // unknown slugs always return a proper 404 status, not a soft-404 page.
  if (!cat.slug) notFound();

  const title = `${cat.name_rw} (${cat.name_en})`;
  const description =
    cat.desc_en ||
    `Explore ${cat.name_en} podcasts on Nova — Christ-centred audio in English and Kinyarwanda.`;

  return {
    title,
    description,
    alternates: { canonical: `/categories/${cat.slug}` },
    openGraph: { title: `${title} — Nova`, description, url: `/categories/${cat.slug}` },
  };
}

export default async function CategoryPage({ params }: { params: { slug: string } }) {
  const fallback = findNovaCategory(params.slug);
  const db = await getDbCategory(params.slug);
  if (!fallback && !db) notFound();
  const cat = mergeCategory(db, fallback);

  let podcasts: any[] = [];
  if (cat.id) {
    const { data } = await selectPublicPodcasts(supabase, PODCAST_CARD_COLUMNS)
      .eq('category_id', cat.id)
      .order('total_listeners', { ascending: false });
    podcasts = (data as any[]) || [];
  }

  const breadcrumbLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://nova.co.rw' },
      { '@type': 'ListItem', position: 2, name: 'Categories', item: 'https://nova.co.rw/categories' },
      { '@type': 'ListItem', position: 3, name: cat.name_en, item: `https://nova.co.rw/categories/${cat.slug}` },
    ],
  };

  const collectionLd = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: `${cat.name_rw} (${cat.name_en}) — Nova`,
    description: cat.desc_en || undefined,
    url: `https://nova.co.rw/categories/${cat.slug}`,
    inLanguage: ['en', 'rw'],
    isPartOf: { '@type': 'WebSite', name: 'Nova', url: 'https://nova.co.rw' },
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: podcasts.length,
      itemListElement: podcasts.map((p, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name: p.title_en || p.title_rw,
        url: `https://nova.co.rw/podcasts/${p.slug || p.id}`,
      })),
    },
  };

  return (
    <div className="container py-10 md:py-14">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd).replace(/</g, '\\u003c') }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(collectionLd).replace(/</g, '\\u003c') }}
      />

      <nav aria-label="Breadcrumb" className="text-xs text-muted mb-6 flex items-center gap-2">
        <Link href="/" className="hover:text-white transition">Home</Link>
        <span>/</span>
        <Link href="/categories" className="hover:text-white transition">Categories</Link>
        <span>/</span>
        <span className="text-white">{cat.name_rw}</span>
      </nav>

      <div className="flex items-center gap-4 mb-2">
        <div
          className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
          style={{ backgroundColor: cat.color + '1a', border: `1px solid ${cat.color}40` }}
        >
          <div className="w-4 h-4 rounded" style={{ backgroundColor: cat.color }} />
        </div>
        <div>
          <h1 className="text-3xl md:text-4xl font-bold leading-tight">{cat.name_rw}</h1>
          <div className="text-sm text-muted">{cat.name_en}</div>
        </div>
      </div>

      {(cat.desc_en || cat.desc_rw) && (
        <p className="text-muted mb-8 max-w-2xl mt-4">
          {cat.desc_en}
          {cat.desc_en && cat.desc_rw ? ' · ' : ''}
          {cat.desc_rw}
        </p>
      )}

      <h2 className="text-lg font-semibold mb-4">
        Podcasts in this category · Podikasti muri iki cyiciro ({podcasts.length})
      </h2>

      {podcasts.length === 0 ? (
        <p className="text-muted">No podcasts in this category yet.</p>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5 md:gap-6">
          {podcasts.map((p) => {
            const title = p.title_en || p.title_rw || 'Untitled';
            const alt = p.title_rw && p.title_rw !== p.title_en ? p.title_rw : null;
            return (
              <Link key={p.id} href={`/podcasts/${p.slug || p.id}`} className="group block">
                <div className="relative aspect-square rounded-xl bg-black/40 overflow-hidden ring-1 ring-white/5 group-hover:ring-primary/50 transition-all duration-300">
                  {p.cover_image_url ? (
                    <Image
                      src={p.cover_image_url}
                      alt={title}
                      fill
                      sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 20vw"
                      className="object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  ) : (
                    <div className="h-full flex items-center justify-center bg-gradient-to-br from-primary/20 to-primary/5" />
                  )}
                </div>
                <div className="mt-3 space-y-1">
                  <h3 className="font-semibold text-white line-clamp-2 leading-snug group-hover:text-primary transition-colors">{title}</h3>
                  {alt && <p className="text-xs text-muted line-clamp-1">{alt}</p>}
                  {p.speaker_name && <p className="text-sm text-muted/90 line-clamp-1">{p.speaker_name}</p>}
                  <span className="text-xs font-bold text-white">
                    {(p.total_episodes ?? 0) === 1 ? '1 Episode' : `${p.total_episodes ?? 0} Episodes`}
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
