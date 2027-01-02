/** @type {import('next').NextConfig} */

// Build the CSP from the URLs the browser really uses. LiveKit, Mercure and
// Supabase endpoints come from the environment so local and hosted builds stay
// aligned. Next.js injects inline scripts and styles, so 'unsafe-inline' stays
// required until a nonce strategy replaces it.
function urlOrigin(raw) {
  if (!raw) return null;
  try {
    const url = new URL(raw.trim().replace(/^['"]|['"]$/g, ''));
    if (!['http:', 'https:', 'ws:', 'wss:'].includes(url.protocol)) return null;
    return url.origin;
  } catch {
    return null;
  }
}

function websocketOrigin(raw) {
  const origin = urlOrigin(raw);
  if (!origin) return null;
  if (origin.startsWith('https:')) return `wss://${origin.slice(8)}`;
  if (origin.startsWith('http:')) return `ws://${origin.slice(7)}`;
  return origin;
}

const isDevelopment = process.env.NODE_ENV === 'development';
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const livekitUrl = process.env.NEXT_PUBLIC_LIVEKIT_SERVER_URL;
const mercureUrl = process.env.NEXT_PUBLIC_MERCURE_URL;
const supabaseOrigin = urlOrigin(supabaseUrl);
const supabaseSocket = websocketOrigin(supabaseUrl);
const livekitSocket = websocketOrigin(livekitUrl);
const mercureOrigin = urlOrigin(mercureUrl);

const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDevelopment ? " 'unsafe-eval'" : ''} https://js.stripe.com`,
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "img-src 'self' data: blob: https://*.supabase.co https://images.pexels.com https://i.pravatar.cc https://cdn.sanity.io",
  "media-src 'self' blob:",
  "worker-src 'self' blob:",
  [
    'connect-src',
    "'self'",
    'https://*.supabase.co',
    'wss://*.supabase.co',
    'https://api.stripe.com',
    'https://r.stripe.com',
    supabaseOrigin,
    supabaseSocket,
    livekitSocket,
    mercureOrigin,
    isDevelopment ? 'ws://localhost:* wss://localhost:*' : null,
  ]
    .filter(Boolean)
    .filter((source, index, all) => all.indexOf(source) === index)
    .join(' '),
  'frame-src https://js.stripe.com https://checkout.stripe.com https://hooks.stripe.com',
  "frame-ancestors 'self'",
  "base-uri 'self'",
  "form-action 'self' https://checkout.stripe.com",
  "object-src 'none'",
].join('; ');

// One year without includeSubDomains/preload: subdomains are not verified yet.
const strictTransportSecurity = 'max-age=31536000';

const nextConfig = {
  reactStrictMode: true,
  allowedDevOrigins: ['172.20.10.3'],
  poweredByHeader: false,
  compress: true,
  images: {
    remotePatterns: [
      {
        protocol: 'http',
        hostname: 'localhost',
        port: '',
      },
      {
        protocol: 'http',
        hostname: 'localhost',
        port: '54321',
      },
      {
        protocol: 'http',
        hostname: '127.0.0.1',
        port: '54321',
      },
      {
        protocol: 'https',
        hostname: '**.supabase.co',
        port: '',
      },
      {
        protocol: 'https',
        hostname: 'cdn.sanity.io',
        port: '',
      },
      {
        protocol: 'https',
        hostname: 'images.pexels.com',
        port: '',
      },
      {
        protocol: 'https',
        hostname: 'i.pravatar.cc',
        port: '',
        pathname: '/**',
        // Avatar selection uses query parameters such as ?img=12.
      },
    ],
    formats: ['image/webp', 'image/avif'],
    minimumCacheTTL: 60,
  },
  experimental: {
    optimizeCss: true,
  },
  // Security headers
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          {
            key: 'X-DNS-Prefetch-Control',
            value: 'on',
          },
          {
            key: 'X-XSS-Protection',
            value: '1; mode=block',
          },
          {
            key: 'X-Frame-Options',
            value: 'SAMEORIGIN',
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'Referrer-Policy',
            value: 'origin-when-cross-origin',
          },
          {
            key: 'Strict-Transport-Security',
            value: strictTransportSecurity,
          },
          {
            // Report-only until the browser check and the production check pass.
            key: 'Content-Security-Policy-Report-Only',
            value: contentSecurityPolicy,
          },
        ],
      },
    ];
  },
};

module.exports = nextConfig;
