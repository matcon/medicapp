/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  reactStrictMode: true,
  poweredByHeader: false,
  images: {
    unoptimized: true,
  },
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: 'http://localhost:3000/api/:path*',
      },
      {
        source: '/health/:path*',
        destination: 'http://localhost:3000/health/:path*',
      },
      {
        source: '/ws/:path*',
        destination: 'http://localhost:3000/ws/:path*',
      },
      {
        source: '/metrics',
        destination: 'http://localhost:3000/metrics',
      },
    ];
  },
};

export default nextConfig;
