import { MetadataRoute } from 'next';
import { NOVA_CATEGORY_SLUGS } from '../lib/categories';
import { supabase } from '../lib/supabaseClient';

async function getCategorySlugs(): Promise<string[]> {
  try {
    const { data } = await supabase
      .from('categories')
      .select('slug')
      .eq('is_active', true);
    const slugs = (data || []).map((r: any) => r.slug).filter(Boolean);
    if (slugs.length) return slugs;
  } catch {}
  return NOVA_CATEGORY_SLUGS;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = 'https://nova.co.rw';
  const now = new Date();
  const categorySlugs = await getCategorySlugs();

  return [
    { url: baseUrl, lastModified: now, changeFrequency: 'daily', priority: 1 },
    { url: `${baseUrl}/podcasts`, lastModified: now, changeFrequency: 'daily', priority: 0.9 },
    { url: `${baseUrl}/episodes`, lastModified: now, changeFrequency: 'daily', priority: 0.9 },
    { url: `${baseUrl}/categories`, lastModified: now, changeFrequency: 'weekly', priority: 0.8 },
    ...categorySlugs.map((slug) => ({
      url: `${baseUrl}/categories/${slug}`,
      lastModified: now,
      changeFrequency: 'weekly' as const,
      priority: 0.8,
    })),
    { url: `${baseUrl}/pricing`, lastModified: now, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${baseUrl}/search`, lastModified: now, changeFrequency: 'weekly', priority: 0.6 },
    { url: `${baseUrl}/about`, lastModified: now, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${baseUrl}/contact`, lastModified: now, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${baseUrl}/login`, lastModified: now, changeFrequency: 'monthly', priority: 0.3 },
    { url: `${baseUrl}/signup`, lastModified: now, changeFrequency: 'monthly', priority: 0.3 },
    { url: `${baseUrl}/privacy`, lastModified: now, changeFrequency: 'yearly', priority: 0.2 },
    { url: `${baseUrl}/terms`, lastModified: now, changeFrequency: 'yearly', priority: 0.2 },
  ];
}
