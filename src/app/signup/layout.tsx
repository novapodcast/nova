import type { Metadata } from 'next';
import { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Sign Up',
  description: 'Create a free Nova account and start listening to Christ-centred podcasts.',
  alternates: { canonical: '/signup' },
};

export default function SignupLayout({ children }: { children: ReactNode }) {
  return children;
}
