/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    serverActions: { bodySizeLimit: "8mb" },
    outputFileTracingIncludes: {
      // Node-condition file tracing never visits assets that only exist for
      // other runtime conditions, so Wrangler fails to bundle them from the
      // OpenNext standalone output. Keep these explicit:
      // - Prisma engineType="client" resolves the workerd entry
      //   (.prisma/client/wasm.js), which requires the WASM query compiler
      //   assets and @prisma/client/runtime/wasm-compiler-edge.js.
      // - @libsql/client resolves to ./lib-esm/web.js under the workerd
      //   export condition, which the Node entry point never imports; its
      //   workerd-only dependencies (@libsql/isomorphic-fetch/ws) need the
      //   same treatment.
      "/**": [
        "./node_modules/.prisma/client/**",
        "./node_modules/@prisma/client/runtime/**",
        "./node_modules/@libsql/client/lib-esm/**",
        "./node_modules/@libsql/isomorphic-fetch/**",
        "./node_modules/@libsql/isomorphic-ws/**",
      ],
    },
  },
};
export default nextConfig;
