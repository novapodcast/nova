import type { Metadata } from 'next';
import { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Search',
  description: 'Search Nova podcasts and episodes by title, speaker or keyword.',
  alternates: { canonical: '/search' },
};

export default function SearchLayout({ children }: { children: ReactNode }) {
  return children;
}
