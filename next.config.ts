import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every screen corner holds UI (sidebar profile, chat send button, header actions), so the
  // development route indicator is off. Next.js still shows compile and runtime errors.
  devIndicators: false,
  async headers() {
    return [
      {
        // Print pages (Phase 3): the PDF worker runs them with JavaScript, so they may only load from this origin and
        // can't be framed. The worker also blocks every other request itself (D32, M0 F11).
        source: "/print/:path*",
        headers: [
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
    ];
  },
};

export default nextConfig;
