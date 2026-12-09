import type { Metadata } from 'next';
import { ReactNode } from 'react';
import { fetchPublicPodcastByIdOrSlug } from '@/lib/data/podcasts';
import { supabase } from '@/lib/supabaseClient';

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  try {
    // params arrive URL-encoded (e.g. slugs containing spaces) — decode first
    const idOrSlug = decodeURIComponent(params.id);
    const res = await fetchPublicPodcastByIdOrSlug(
      idOrSlug,
      supabase,
      'id, slug, title_en, title_rw, description_en, cover_image_url'
    );
    const podcast = res.data as any;
    if (!podcast) return { title: 'Podcast' };

    const title = podcast.title_en || podcast.title_rw || 'Podcast';
    const description = (podcast.description_en || '').slice(0, 160) || `Listen to ${title} on Nova.`;
    const canonical = `/podcasts/${podcast.slug || podcast.id}`;

    return {
      title,
      description,
      alternates: { canonical },
      openGraph: {
        title: `${title} — Nova`,
        description,
        url: canonical,
        images: podcast.cover_image_url ? [{ url: podcast.cover_image_url }] : undefined,
      },
    };
  } catch {
    return { title: 'Podcast' };
  }
}

export default function PodcastDetailLayout({ children }: { children: ReactNode }) {
  return children;
}
