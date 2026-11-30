import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'RP Intelligence',
    short_name: 'RP Intel',
    description: 'RP Intelligence — Rappahannock Petroleum operations platform',
    start_url: '/mobile',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#16243d',
    orientation: 'portrait',
    icons: [
      {
        src: '/icon-192-v2.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icon-512-v2.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
    ],
    shortcuts: [
      {
        name: 'Forms',
        short_name: 'Forms',
        url: '/forms',
        description: 'Surveys, test reports, job tickets and receipts',
      },
      {
        name: 'Clock In / Out',
        short_name: 'Clock',
        url: '/shop/clock',
        description: 'Clock in or out of your shift',
      },
      {
        name: 'My Plate',
        short_name: 'Plate',
        url: '/my',
        description: 'What is on your plate today',
      },
    ],
  }
}
