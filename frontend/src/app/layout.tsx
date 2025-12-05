import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import { AppProviders } from '@/core/providers';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-sans',
});

export const metadata: Metadata = {
  title: 'Astro Wall | Decentralized Canvas on Stellar',
  description:
    'The first 100% decentralized and community-driven digital canvas on Stellar/Soroban. No companies, no intermediaries.',
  keywords: ['stellar', 'soroban', 'nft', 'pixel', 'canvas', 'decentralized', 'web3'],
  authors: [{ name: 'Astro Wall Community' }],
  openGraph: {
    title: 'Astro Wall',
    description: 'Decentralized Canvas on Stellar',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Astro Wall',
    description: 'Decentralized Canvas on Stellar',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#0A0A0A',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={inter.variable}>
      <body>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
