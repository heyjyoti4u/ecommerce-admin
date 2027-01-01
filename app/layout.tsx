import type { Metadata, Viewport } from 'next'
import ServiceWorkerRegister from '@/components/service-worker-register'
import './globals.css'

export const metadata: Metadata = {
  title: 'ORO Operations',
  description: 'ORO store operations dashboard',
  manifest: '/manifest.webmanifest',
  applicationName: 'ORO Operations',
  appleWebApp: { capable: true, title: 'ORO Admin', statusBarStyle: 'default' },
  icons: { icon: '/icons/oro.svg', apple: '/icons/apple-touch-icon.png' },
  robots: { index: false, follow: false },
}

export const viewport: Viewport = {
  themeColor: '#202e26',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body><ServiceWorkerRegister />{children}</body></html>
}
