/** @type {import('next').NextConfig} */
const nextConfig = {
  // Site 100% estático: as páginas das leis são geradas no build e os blocos de texto ficam em public/data.
  output: 'export',
  trailingSlash: true,
  images: { unoptimized: true },
  reactStrictMode: true,
};
export default nextConfig;
