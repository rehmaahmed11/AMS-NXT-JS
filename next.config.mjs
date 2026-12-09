/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    serverActions: { bodySizeLimit: "8mb" },
    outputFileTracingIncludes: {
      "/**": [
        "./node_modules/.prisma/client/wasm.js",
        "./node_modules/.prisma/client/wasm-worker-loader.mjs",
        "./node_modules/.prisma/client/wasm-edge-light-loader.mjs",
        "./node_modules/.prisma/client/query_engine_bg.js",
        "./node_modules/.prisma/client/query_engine_bg.wasm",
        "./node_modules/@prisma/client/runtime/wasm.js",
      ],
    },
  },
};
export default nextConfig;
