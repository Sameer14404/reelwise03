import type { Metadata } from 'next';
import { Inter, Spline_Sans_Mono } from 'next/font/google';
import type { ReactNode } from 'react';
import './globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });
const splineMono = Spline_Sans_Mono({ subsets: ['latin'], weight: '500', variable: '--font-spline-mono' });

export const metadata: Metadata = {
  title: 'Reelwise — Turn any idea into a reel',
  description: 'Motion graphics, AI voiceover and captions. No camera, no editing.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${splineMono.variable}`} data-scroll-behavior="smooth">
      <body>{children}</body>
    </html>
  );
}
