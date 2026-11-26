/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  reactStrictMode: false, // Prevents camera double initialization in strict mode
};

module.exports = nextConfig;
