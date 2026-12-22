import type { Metadata, Viewport } from 'next';
import { Toaster } from 'sonner';
import '@fontsource-variable/plus-jakarta-sans';
import '@fontsource-variable/bricolage-grotesque';
import '../style/tailwind.css';

// Pages render per request so the security nonce on each script is fresh.
export const dynamic = 'force-dynamic';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
};

export const metadata: Metadata = {
  title: 'G-Force - Security Management Platform',
  description:
    'G-Force connects security companies with clients in Lusaka for real-time emergency dispatch, guard verification, and service bookings.',
  icons: { icon: [{ url: '/homepage.png', type: 'image/png' }], apple: [{ url: '/icons/apple-touch-icon.png' }] },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        {children}
        <Toaster
          position="bottom-right"
          theme="dark"
          toastOptions={{
            style: {
              background: 'var(--card)',
              border: '1px solid var(--border)',
              color: 'var(--foreground)',
            },
          }}
        />
      </body>
    </html>
  );
}
