"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { stripLang } from "@/lib/locale";
import { hasTrackableReferrer } from "@/lib/storefront-analytics";

type MetaPixel = {
  (...args: unknown[]): void;
  callMethod?: (...args: unknown[]) => void;
  disablePushState?: boolean;
  loaded: boolean;
  push: MetaPixel;
  queue: IArguments[];
  version: string;
};

let lastPageView: string | undefined;
let initialized = false;
const CHECKOUT_PATHS = new Set(["/create", "/request"]);

/** Fires the event in the browser and on the server with one event_id, so Meta deduplicates them. */
function track(pixelId: string, name: string, contentId?: string) {
  const { fbq } = window as Window & { fbq?: MetaPixel };
  if (!fbq) return;
  const eventId = crypto.randomUUID();
  fbq("trackSingle", pixelId, name, contentId ? { content_ids: [contentId], content_type: "product" } : {}, { eventID: eventId });
  void fetch("/api/marketing/event", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name, eventId, url: window.location.href, ...(contentId ? { contentId } : {}) }),
    keepalive: true,
  }).catch(() => {});
}

export function pauseMetaPixel() {
  const { fbq } = window as Window & { fbq?: MetaPixel };
  fbq?.("consent", "revoke");
  lastPageView = undefined;
}

function loadMetaPixel() {
  const pixelWindow = window as Window & { fbq?: MetaPixel; _fbq?: MetaPixel };
  if (pixelWindow.fbq) return pixelWindow.fbq;

  const fbq = function (...args: unknown[]) {
    if (fbq.callMethod) {
      fbq.callMethod(...args);
    } else {
      // Meta's bootstrap queues its original Arguments object.
      // eslint-disable-next-line prefer-rest-params
      fbq.queue.push(arguments);
    }
  } as MetaPixel;
  fbq.push = fbq;
  fbq.loaded = true;
  fbq.version = "2.0";
  fbq.queue = [];
  // Route changes are tracked below so history updates cannot fire duplicate PageViews.
  fbq.disablePushState = true;
  pixelWindow.fbq = fbq;
  pixelWindow._fbq ??= fbq;

  const script = document.createElement("script");
  script.async = true;
  script.src = "https://connect.facebook.net/en_US/fbevents.js";
  document.head.prepend(script);
  return fbq;
}

export default function StorefrontMetaPixel({ pixelId }: { pixelId: string }) {
  const pathname = usePathname();

  useEffect(() => {
    if (!pathname || pathname === lastPageView) return;
    if (!hasTrackableReferrer(document.referrer, window.location.host)) return;

    const fbq = loadMetaPixel();
    if (!lastPageView) fbq("consent", "grant");
    if (!initialized) {
      fbq("set", "autoConfig", false, pixelId);
      fbq("init", pixelId);
      initialized = true;
    }

    lastPageView = pathname;
    track(pixelId, "PageView");
    const template = /^\/t\/([^/]+)\/?$/.exec(stripLang(pathname).path)?.[1];
    if (template) track(pixelId, "ViewContent", decodeURIComponent(template));
  }, [pathname, pixelId]);

  useEffect(() => {
    function onClick(event: MouseEvent) {
      if (!lastPageView || event.defaultPrevented || event.button !== 0) return;
      const link = (event.target as Element | null)?.closest?.("a[href]");
      if (!(link instanceof HTMLAnchorElement)) return;
      const url = new URL(link.href, window.location.href);
      if (url.origin !== window.location.origin || !CHECKOUT_PATHS.has(stripLang(url.pathname).path)) return;
      track(pixelId, "InitiateCheckout", url.searchParams.get("t") ?? undefined);
    }
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [pixelId]);

  return null;
}
