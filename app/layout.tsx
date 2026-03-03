/**
 * Root Layout — app shell with font loading, metadata, and global providers.
 * Source: docs/06-system-architecture.md (app/layout.tsx)
 *
 * WHY Server Component: The root layout does not need interactivity.
 * Fonts are loaded here so they're available to all client components.
 * The ErrorBoundary wraps children at the layout level.
 */

import { Inter, JetBrains_Mono } from 'next/font/google'

import './globals.css'

import type { Metadata, Viewport } from 'next'

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-primary',
  display: 'swap',
  weight: ['300', '400', '600'],
})

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  display: 'swap',
  weight: ['300', '400'],
})

export const metadata: Metadata = {
  title: 'KESSLER — Orbital Surveillance System',
  description:
    'Real-time 3D visualization of tracked orbital objects with conjunction assessment.',
  keywords: [
    'satellite',
    'orbital',
    'debris',
    'space',
    'visualization',
    'conjunction',
    'Kessler',
  ],
  authors: [{ name: 'Kessler Team' }],
}

export const viewport: Viewport = {
  themeColor: '#000000',
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <body>{children}</body>
    </html>
  )
}
