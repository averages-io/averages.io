import type { Metadata } from "next";
import "./lib/averages-avatar.css";
import { APP_BUILD, APP_MANIFEST, JS } from "./lib/js-version";
import { STORAGE_RENAME_JS } from "./lib/theme-boot";

const TYPEKIT_CSS = "https://use.typekit.net/gsk6off.css";
const FONT_LOADER = `(function(){
  function load(){
    if (document.getElementById('avTypekit')) return;
    var l = document.createElement('link');
    l.id = 'avTypekit'; l.rel = 'stylesheet'; l.href = '${TYPEKIT_CSS}';
    if (document.body === null) l.setAttribute('blocking', 'render');
    document.head.appendChild(l);
  }
  window.__averagesLoadFonts = load;
  try {
    var o = JSON.parse(localStorage.getItem('averages_settings_options') || '{}') || {};
    if (o.potatoMode === true) return;
  } catch (e) {}
  load();
})();`;

const DESCRIPTION = "Because schoolwork should be simple. Grades, assignments and class files in one place.";

export const metadata: Metadata = {
  metadataBase: new URL("https://app.averages.io"),
  description: DESCRIPTION,
  openGraph: {
    type: "website",
    siteName: "Averages.io",
    title: "Averages.io",
    description: DESCRIPTION,
    // No url here: it would be inherited by every page, so a shared /grades
    // link would claim to be the sign-in page. Without it the link is its own.
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "Averages.io: Do school, your way. The Averages.io home page with grades and assignments." }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Averages.io",
    description: DESCRIPTION,
    images: ["/og.png"],
  },
};

/**
 * Only for the few pages Next.js serves: setup (/onboard), /signout, /scan, and the two that only send the browser on
 * ("/" and the 404). The app itself is built from fs-src/ by scripts/build-fs.mjs, with its own <head>.
 * It adds no styling: setup brings its own.
 */
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* the old saved names move first (schoolagy_* -> averages_*), before anything reads them */}
        <script dangerouslySetInnerHTML={{ __html: STORAGE_RENAME_JS }} />
        <link rel="preconnect" href="https://api.averages.io" />
        <link rel="preconnect" href="https://use.typekit.net" />
        <link rel="preconnect" href="https://p.typekit.net" crossOrigin="anonymous" />
        {/* Puffin, via Adobe Fonts: setup's font. Not in Potato mode */}
        <script dangerouslySetInnerHTML={{ __html: FONT_LOADER }} />
        <noscript>
          <link rel="stylesheet" href={TYPEKIT_CSS} />
        </noscript>
        <script src={JS["averages-features.js"]} />
        <script src={JS["averages-tz.js"]} />
        {/* this build's id, for "Finish updating" (averages-install.js; scripts/port-pages.mjs) */}
        <script dangerouslySetInnerHTML={{ __html: `window.AVG_BUILD=${JSON.stringify(APP_BUILD)};window.AVG_APP=${JSON.stringify(APP_MANIFEST)};` }} />
        <script src={JS["averages-install.js"]} />
        <script src={JS["averages-totab.js"]} />
        <script src={JS["averages-avatar.js"]} />
      </head>
      {/* no inline style on <body>: it would beat setup's own */}
      <body>{children}</body>
    </html>
  );
}
