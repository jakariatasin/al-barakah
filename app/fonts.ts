import localFont from 'next/font/local'

/** Self-hosted Kalpurush. next/font sets font-display: swap. */
export const kalpurush = localFont({
  src: [
    {
      path: '../public/fonts/Kalpurush.woff2',
      weight: '400',
      style: 'normal',
    },
    {
      path: '../public/fonts/Kalpurush.ttf',
      weight: '400',
      style: 'normal',
    },
  ],
  display: 'swap',
  variable: '--font-kalpurush',
  fallback: ['Noto Sans Bengali', 'Hind Siliguri', 'sans-serif'],
  adjustFontFallback: false,
})
