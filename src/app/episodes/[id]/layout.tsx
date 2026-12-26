import type { Metadata } from 'next';
import { ReactNode } from 'react';
import { supabase } from '@/lib/supabaseClient';

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  try {
    // params arrive URL-encoded — decode before querying
    const idOrSlug = decodeURIComponent(params.id);
    const isUuid = /^[0-9a-f-]{36}$/i.test(idOrSlug);
    const { data } = await supabase
      .from('episodes')
      .select('id, slug, title_en, title_rw, description_en, meta_title_en, meta_description_en, og_image_url, cover_image_url')
      .eq(isUuid ? 'id' : 'slug', idOrSlug)
      .in('status', ['published', 'scheduled'])
      .maybeSingle();
    if (!data) return { title: 'Episode' };

    const title = data.meta_title_en || data.title_en || data.title_rw || 'Episode';
    const description =
      (data.meta_description_en || data.description_en || '').slice(0, 160) ||
      `Listen to ${title} on Nova.`;
    const canonical = `/episodes/${data.slug || data.id}`;
    const image = data.og_image_url || data.cover_image_url;

    return {
      title,
      description,
      alternates: { canonical },
      openGraph: {
        title: `${title} — Nova`,
        description,
        url: canonical,
        images: image ? [{ url: image }] : undefined,
      },
    };
  } catch {
    return { title: 'Episode' };
  }
}

export default function EpisodeDetailLayout({ children }: { children: ReactNode }) {
  return children;
}
