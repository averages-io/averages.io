"use client";
// An address nothing is at: the app's own 404 page (fs-src/404.html, built to /not-found), which says which address.
import { useEffect } from "react";

export default function NotFound() {
  useEffect(() => {
    window.location.replace("/not-found?from=" + encodeURIComponent(window.location.pathname + window.location.search));
  }, []);
  return null;
}
