import type { Metadata } from "next";
import "./globals.css";
import "./bloom.css";

export const metadata: Metadata = {
  title: "Bloom, with love",
  description: "Personal digital gifts, heartfelt notes, and beautiful 3D surprises.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}



