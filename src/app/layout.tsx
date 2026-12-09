import type { Metadata } from 'next';
import './globals.css';
import { ReactNode } from 'react';
import Shell from '../components/Shell';

export const metadata: Metadata = {
  metadataBase: new URL('https://nova.co.rw'),
  title: {
    default: 'Nova — The 1000 Free Solutions',
    template: '%s | Nova',
  },
  description:
    'Christ-centred audio for the whole person — podcasts in English and Kinyarwanda across seven life categories. Start listening free.',
  alternates: {
    canonical: '/',
  },
  openGraph: {
    type: 'website',
    url: '/',
    siteName: 'Nova',
    title: 'Nova — The 1000 Free Solutions',
    description:
      'Christ-centred audio for the whole person — podcasts in English and Kinyarwanda across seven life categories. Start listening free.',
    images: [{ url: '/web-app-manifest-512x512.png', width: 512, height: 512, alt: 'Nova' }],
    locale: 'en_US',
    alternateLocale: ['rw_RW'],
  },
  twitter: {
    card: 'summary',
    title: 'Nova — The 1000 Free Solutions',
    description:
      'Christ-centred audio for the whole person — podcasts in English and Kinyarwanda across seven life categories.',
    images: ['/web-app-manifest-512x512.png'],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1 },
  },
  icons: {
    icon: [
      { url: '/favicon.ico' },
      { url: '/favicon.svg', type: 'image/svg+xml' },
      { url: '/favicon-96x96.png', sizes: '96x96' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180' }],
  },
  manifest: '/site.webmanifest',
};

const organizationJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  name: 'Nova',
  url: 'https://nova.co.rw',
  logo: 'https://nova.co.rw/web-app-manifest-512x512.png',
  sameAs: [
    'https://twitter.com/novapodcast',
    'https://instagram.com/novapodcast',
    'https://facebook.com/novapodcast',
    'https://youtube.com/@novapodcast',
  ],
};

const websiteJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  name: 'Nova — The 1000 Free Solutions',
  url: 'https://nova.co.rw',
  inLanguage: ['en', 'rw'],
  publisher: { '@type': 'Organization', name: 'Nova' },
};

function JsonLd({ data }: { data: Record<string, unknown> }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }}
    />
  );
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[var(--background)] text-[var(--text)]">
        <JsonLd data={organizationJsonLd} />
        <JsonLd data={websiteJsonLd} />
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
