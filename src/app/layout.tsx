import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "GeoPermits QA Testing Tool",
  description:
    "Client-side GeoPermits workflow JSON simulator, conditional form tester, PDF template validator, and QA diagnostics workbench.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased min-h-screen">{children}</body>
    </html>
  );
}
