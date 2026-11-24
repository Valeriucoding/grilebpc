import type { Metadata, Viewport } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Grile BPC — Exersează și învață',
  description: 'Exersează cu teste Grile BPC: 10 întrebări și revizuirea răspunsurilor la final.',
  generator: 'v0.app',
  icons: {
    icon: [{ url: '/ase-bucharest-fire.webp', type: 'image/webp', sizes: '512x512' }],
    apple: '/apple-icon.png',
  },
}

export const viewport: Viewport = {
  colorScheme: 'light',
  themeColor: '#f4f6fc',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="ro">
      <body className="antialiased">
        {children}
      </body>
    </html>
  )
}
