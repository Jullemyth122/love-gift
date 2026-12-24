import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Admin · Direct QR Verification | Aphrodite",
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return children;
}
