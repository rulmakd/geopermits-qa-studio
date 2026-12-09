import type { Metadata } from "next";
import { ThemeProvider } from "@/components/ThemeProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: "GeoPermits QA Testing Tool",
  description:
    "Client-side GeoPermits workflow JSON simulator, conditional form tester, PDF template validator, and QA diagnostics workbench.",
};

const themeInitScript = `
(function() {
  try {
    var saved = localStorage.getItem('geopermits-qa-theme');
    var mode = (saved === 'light' || saved === 'dark' || saved === 'system') ? saved : 'system';
    var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    var resolved = mode === 'system' ? (prefersDark ? 'dark' : 'light') : mode;
    var root = document.documentElement;
    if (resolved === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.dataset.theme = resolved;
    root.style.colorScheme = resolved;

    var prefsRaw = localStorage.getItem('geopermits-qa-preferences');
    var density = 'comfortable';
    if (prefsRaw) {
      var prefs = JSON.parse(prefsRaw);
      if (prefs && (prefs.uiDensity === 'compact' || prefs.uiDensity === 'comfortable')) {
        density = prefs.uiDensity;
      }
    }
    root.dataset.density = density;
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="antialiased min-h-screen transition-colors duration-200">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
