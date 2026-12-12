// Shared definition of Nova's seven life categories.
// Values mirror the seeded `categories` table rows (supabase/migrations/
// 20260504_categories_table.sql) and the copy previously hardcoded on the
// About page — descriptions are the existing client-approved text.

export interface NovaCategory {
  slug: string;
  name_en: string;
  name_rw: string;
  desc_en: string;
  desc_rw: string;
  color: string;
}

export const NOVA_CATEGORIES: NovaCategory[] = [
  { slug: 'ijuru',    name_en: 'Heaven',         name_rw: 'IJURU',    color: '#3b82f6', desc_en: 'Spiritual growth and faith',   desc_rw: 'Imana n\'ubuzima bw\'umwuka' },
  { slug: 'urugo',    name_en: 'Home',           name_rw: 'URUGO',    color: '#8b5cf6', desc_en: 'Family and household',         desc_rw: 'Umuryango n\'urugo' },
  { slug: 'kwimenya', name_en: 'Self-Knowledge', name_rw: 'KWIMENYA', color: '#ec4899', desc_en: 'Personal development',         desc_rw: 'Kwimenya no gukura' },
  { slug: 'ubumana',  name_en: 'Divinity',       name_rw: 'UBUMANA',  color: '#f59e0b', desc_en: 'Relationships',                desc_rw: 'Ubucuti n\'ubumwe' },
  { slug: 'kurera',   name_en: 'Parenting',      name_rw: 'KURERA',   color: '#10b981', desc_en: 'Raising children',             desc_rw: 'Uburere bw\'abana' },
  { slug: 'urukundo', name_en: 'Love',           name_rw: 'URUKUNDO', color: '#ef4444', desc_en: 'Love and relationships',       desc_rw: 'Urukundo n\'imibanire' },
  { slug: 'ubukire',  name_en: 'Prosperity',     name_rw: 'UBUKIRE',  color: '#84cc16', desc_en: 'Wealth and abundance',         desc_rw: 'Ubukire n\'iterambere' },
];

export const NOVA_CATEGORY_SLUGS = NOVA_CATEGORIES.map((c) => c.slug);

export function findNovaCategory(slug: string): NovaCategory | undefined {
  return NOVA_CATEGORIES.find((c) => c.slug === slug.toLowerCase());
}
