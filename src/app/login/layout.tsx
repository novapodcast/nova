import type { Metadata } from 'next';
import { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Sign In',
  description: 'Sign in to Nova to continue listening, manage your subscription and track your progress.',
  alternates: { canonical: '/login' },
};

export default function LoginLayout({ children }: { children: ReactNode }) {
  return children;
}
