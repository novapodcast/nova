import type { Metadata } from 'next';
import Link from 'next/link';
import { NOVA_CATEGORIES } from '@/lib/categories';
import CategoryIcon from '@/components/CategoryIcon';

export const metadata: Metadata = {
  title: 'Seven Categories',
  description:
    'Explore Nova\'s seven life categories — IJURU, URUGO, KWIMENYA, UBUMANA, KURERA, URUKUNDO and UBUKIRE — Christ-centred podcasts in English and Kinyarwanda.',
  alternates: { canonical: '/categories' },
};

export default function CategoriesPage() {
  return (
    <div className="container py-10 md:py-14">
      <nav aria-label="Breadcrumb" className="text-xs text-muted mb-6 flex items-center gap-2">
        <Link href="/" className="hover:text-white transition">Home</Link>
        <span>/</span>
        <span className="text-white">Categories</span>
      </nav>

      <h1 className="text-3xl md:text-4xl font-bold mb-2">Seven Categories</h1>
      <p className="text-muted mb-8 max-w-2xl">
        Each category speaks to a part of your life — spirit, mind, family, relationships and purpose.
      </p>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 max-w-4xl">
        {NOVA_CATEGORIES.map((cat) => (
          <Link
            key={cat.slug}
            href={`/categories/${cat.slug}`}
            title={cat.desc_en}
            className="rounded-xl p-4 border border-white/5 bg-white/[0.02] hover:bg-white/5 hover:border-white/15 transition"
          >
            <div
              className="w-9 h-9 rounded-lg mb-3 flex items-center justify-center"
              style={{ backgroundColor: cat.color + '1a', color: cat.color, border: `1px solid ${cat.color}40` }}
            >
              <CategoryIcon slug={cat.slug} size={20} />
            </div>
            <div className="font-bold">{cat.name_rw}</div>
            <div className="text-xs text-muted mt-0.5">{cat.name_en} · {cat.desc_en}</div>
          </Link>
        ))}
      </div>
    </div>
  );
}
