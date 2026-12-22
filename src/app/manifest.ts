import type { MetadataRoute } from 'next';

// Lets a phone add G-Force to its home screen. iPhones only allow alerts from there.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'G-Force', short_name: 'G-Force', start_url: '/', display: 'standalone',
    background_color: '#000000', theme_color: '#000000',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
  };
}
