/** @type {import('next').NextConfig} */

// In dev (pnpm dev) this is empty string, so all paths are root-relative.
// In the GitHub Pages build this is set to /Kessler---3D-Satellite-Simulation
// so every asset URL is correctly prefixed for the repo sub-path.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? ''

// output:'export' is ONLY enabled for GitHub Pages deploys.
// Regular `pnpm build` (CI, local preview) produces a normal Next.js server
// build so API routes are fully exercised. Static export happens only in the
// deploy workflow where GITHUB_PAGES=true is set and app/api is removed first.
const isGithubPages = process.env.GITHUB_PAGES === 'true'

const nextConfig = {
  ...(isGithubPages
    ? {
        // Static HTML export — required for GitHub Pages (no Node server).
        output: 'export',
        // Emit /foo/index.html so GitHub Pages directory URLs resolve without 404.
        trailingSlash: true,
        // next/image optimisation requires a server; disable for static export.
        images: { unoptimized: true },
      }
    : {}),
  basePath,
  reactStrictMode: true,
  transpilePackages: ['three'],
}

export default nextConfig
