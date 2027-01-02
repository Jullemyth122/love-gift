import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 3D models are versioned by file name (wall-e.v1.glb), so browsers may keep them for good.
  async headers() {
    const noIndex = [{ key: "X-Robots-Tag", value: "noindex, nofollow" }];
    return [
      { source: "/models/:file*.glb", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      // Gifts and private keepsake viewers are never indexed by search crawlers.
      { source: "/", has: [{ type: "query", key: "tx" }], headers: noIndex },
      { source: "/", has: [{ type: "query", key: "id" }], headers: noIndex },
      { source: "/keepsake", headers: noIndex },
    ];
  },
};

export default nextConfig;
