import type { Metadata, Viewport } from 'next'
import { Barlow_Condensed, IBM_Plex_Sans, IBM_Plex_Mono } from 'next/font/google'
import './globals.css'
import { PWARegister } from '@/components/pwa-register'
import { themeScript } from '@/components/ui/theme-toggle'
import { desktopAppStartScript } from '@/lib/pwa-desktop-start'
import { DemoBanner } from '@/components/demo-banner'
import { IS_DEMO } from '@/lib/demo'

// The Action Board's type: condensed caps for headings, Plex for reading, Plex Mono for site numbers and counts.
const displayFont = Barlow_Condensed({ variable: '--font-barlow', subsets: ['latin'], weight: ['600', '700'] })
const bodyFont = IBM_Plex_Sans({ variable: '--font-plex-sans', subsets: ['latin'], weight: ['400', '500', '600', '700'] })
const monoFont = IBM_Plex_Mono({ variable: '--font-plex-mono', subsets: ['latin'], weight: ['400', '500', '600'] })

export const metadata: Metadata = {
  title: 'RP Intelligence',
  description: IS_DEMO ? 'RP Intelligence demo — field service, construction and fleet operations platform (sample data)' : 'RP Intelligence — Rappahannock Petroleum operations platform',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'RP Intel',
  },
  formatDetection: { telephone: false },
  // What a texted or emailed link shows (Messages, Slack ...): the RP Intelligence icon and name.
  metadataBase: new URL(IS_DEMO ? 'https://demo.rpintelligence.app' : 'https://rpintelligence.app'),
  openGraph: {
    type: 'website', siteName: 'RP Intelligence', title: 'RP Intelligence',
    description: IS_DEMO ? 'Field service, construction and fleet operations platform (sample data)' : 'Rappahannock Petroleum operations platform',
    images: [{ url: '/icon-512-v2.png', width: 512, height: 512, alt: 'RP Intelligence' }],
  },
  twitter: { card: 'summary', title: 'RP Intelligence', images: ['/icon-512-v2.png'] },
  icons: {
    apple: '/apple-touch-icon-v2.png',
  },
}

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#111827' },
  ],
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${displayFont.variable} ${bodyFont.variable} ${monoFont.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        {/* Sets light/dark before first paint so there is no flash. */}
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        {/* The installed app on a computer opens the person's start page, not the phone tiles (lib/pwa-desktop-start.ts). */}
        <script dangerouslySetInnerHTML={{ __html: desktopAppStartScript }} />
        <PWARegister />
        <DemoBanner />
        {children}
      </body>
    </html>
  )
}
