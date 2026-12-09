import type { Metadata } from 'next';
import { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Terms of Service',
  description: 'Nova terms of service — the rules for using the Nova platform.',
  alternates: { canonical: '/terms' },
};

export default function TermsLayout({ children }: { children: ReactNode }) {
  return children;
}
