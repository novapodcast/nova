import type { Metadata } from 'next';
import { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'About Nova',
  description:
    'Nova — The 1000 Free Solutions: Christ-centred audio for the whole person, spoken in your language. Seven life categories, one mission.',
  alternates: { canonical: '/about' },
};

export default function AboutLayout({ children }: { children: ReactNode }) {
  return children;
}
