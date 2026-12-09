import type { Metadata } from 'next';
import { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Plans & Pricing',
  description:
    'Nova plans and pricing — free and premium access to Christ-centred podcasts in English and Kinyarwanda.',
  alternates: { canonical: '/pricing' },
};

export default function PricingLayout({ children }: { children: ReactNode }) {
  return children;
}
