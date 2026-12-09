import type { Metadata } from 'next';
import { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Podcasts',
  description:
    'Browse Christ-centred podcasts across seven life categories — Heaven, Home, Self-Knowledge, Community, Parenting, Love and Prosperity.',
  alternates: { canonical: '/podcasts' },
};

export default function PodcastsLayout({ children }: { children: ReactNode }) {
  return children;
}
