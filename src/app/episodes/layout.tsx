import type { Metadata } from 'next';
import { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Episodes',
  description:
    'Listen to Nova episodes — Christ-centred audio stories and teachings in English and Kinyarwanda.',
  alternates: { canonical: '/episodes' },
};

export default function EpisodesLayout({ children }: { children: ReactNode }) {
  return children;
}
