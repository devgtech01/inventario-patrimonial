/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  reactStrictMode: false, // Prevents camera double initialization in strict mode
  // Libera explicitamente a câmera para o próprio site (leitor de código de barras)
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [{ key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" }],
      },
    ];
  },
};

module.exports = nextConfig;
