"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { getSession, loadBundle, restoreSyncedSetup, seedSyncedRecord, signOut } from "../lib/averages";
import { installNsfwGlobal, preloadNsfwModel } from "../lib/nsfw";
import { SPLASH_CSS, SPLASH_JS, SPLASH_KEY, SPLASH_MIN_MS } from "../lib/splash";
import { I18NV, JS } from "../lib/js-version";
import { THEME_BOOT_JS } from "../lib/theme-boot";

type Splash = { on: boolean; at: number; hide: () => void };
const splash = () => (window as unknown as { __averagesSplash?: Splash }).__averagesSplash;

/** The app's other languages (public/js/averages-i18n.js), with this page's words in; never waits long for them. */
function loadWords(): Promise<void> {
  const w = window as any;
  const words = new Promise<void>((done) => {
    if (w.AvI18n) return done();
    w.AVG_I18NV = I18NV;
    const s = document.createElement("script");
    s.src = JS["averages-i18n.js"];
    s.onload = () => void Promise.resolve(w.AvI18n?.ready).then(() => done(), () => done());
    s.onerror = () => done();   // stays English
    document.head.appendChild(s);
  });
  return Promise.race([words, new Promise<void>((done) => window.setTimeout(done, 2500))]);
}

/**
 * Setup (/onboard): pages-src/onboarding.html, put on the page as it is once the API says who this is. Its markup,
 * styles and script come in through scripts/port-pages.mjs. Until then only the logo shows (lib/splash.ts).
 * Every other page of the app is built from fs-src/ (scripts/build-fs.mjs) and never comes through here.
 */
export default function SetupPage({ title, bodyHtml, scriptJs }: { title: string; bodyHtml: string; scriptJs: string }) {
  const [ready, setReady] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    document.title = title;
  }, [title]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // the server says who this is, never this browser's storage
      const session = await getSession();
      if (cancelled) return;
      if (session.mode === "out") {
        window.location.href = "/";
        return;
      }
      const live = session.mode === "live";
      if (live) {
        // "/" can open the start page again right away (worker/index.js marks it bounced for 15 s)
        try {
          document.cookie = `averages_bounced=; Path=/; Max-Age=0; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
        } catch {
          /* cookies off */
        }
      }

      // set up before, on another device: their account's copy comes back instead of doing it again
      if (live && !session.incognito) {
        let done = false;
        try {
          done = window.localStorage.getItem("averages_onboarded") === "1" || window.localStorage.getItem("averages_account_mode") === "incognito";
        } catch {
          /* storage off */
        }
        if (!done && (await restoreSyncedSetup())) {
          if (cancelled) return;
          try {
            window.sessionStorage.removeItem(SPLASH_KEY);
          } catch {
            /* storage off */
          }
          window.location.replace("/home");
          return;
        }
        if (cancelled) return;
      }

      // what the page's script reads
      const w = window as any;
      installNsfwGlobal();
      if (live) w.__averagesSeedSync = seedSyncedRecord;   // its last step saves the setup to the account
      w.__averagesSignOut = async () => { try { await signOut(); } finally { window.location.href = "/?signedout=1"; } };
      w.__AVERAGES_MODE__ = session.mode;
      w.__AVERAGES_NAME__ = typeof session.name === "string" ? session.name : "";
      w.__AVERAGES_SCHOOL_EMAIL__ = typeof session.email === "string" ? session.email : "";
      w.__AVERAGES_PROVIDER__ = live ? "schoology" : "";
      let picked = false;
      try {
        if (session.incognito) window.localStorage.setItem("averages_account_mode", "incognito");
        picked = window.localStorage.getItem("averages_account_mode") === "incognito";
      } catch {
        /* storage blocked: only the API's answer counts */
      }
      w.__AVERAGES_INCOGNITO__ = { on: !!session.incognito || picked, locked: !!session.incognito };

      const words = loadWords();

      // their classes are asked for meanwhile, so Home opens with them (it reads the same copy)
      if (live) void loadBundle();

      const s = splash();
      if (s?.on) {
        const left = SPLASH_MIN_MS - (performance.now() - s.at);
        if (left > 0) await new Promise((done) => window.setTimeout(done, left));
        if (cancelled) return;
      }
      await words;   // so it opens in the student's language
      if (cancelled) return;
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // before the browser paints, so the page never shows without what its script draws
  useLayoutEffect(() => {
    if (!ready || started.current) return;
    started.current = true;
    const script = document.createElement("script");
    script.text = scriptJs;
    document.body.appendChild(script);
    splash()?.hide();
    // the picture check's model: several megabytes, so only once the page is up
    window.setTimeout(preloadNsfwModel, 1200);
  }, [ready, scriptJs]);

  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_JS }} />
      <style dangerouslySetInnerHTML={{ __html: SPLASH_CSS }} />
      <script dangerouslySetInnerHTML={{ __html: SPLASH_JS }} />
      {/* display:contents: the page's own top element has to sit right in <body>, which it styles as its layout */}
      {ready && <div style={{ display: "contents" }} dangerouslySetInnerHTML={{ __html: bodyHtml }} />}
    </>
  );
}
