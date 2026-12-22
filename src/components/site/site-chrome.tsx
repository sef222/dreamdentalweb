"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";
import { getAlternateHref } from "@/lib/i18n";
import { SiteHeader } from "./site-header";
import { MobileDrawer } from "./mobile-drawer";

gsap.registerPlugin(useGSAP);

type SiteChromeProps = {
  overlayHero?: boolean;
  locale?: "en" | "ar";
};

export function SiteChrome({
  overlayHero = false,
  locale = "en",
}: SiteChromeProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const pathname = usePathname();
  const switchHref = getAlternateHref(pathname, locale === "ar" ? "en" : "ar");
  const menuOpenRef = useRef(menuOpen);
  const drawerRef = useRef<HTMLDivElement | null>(null);
  const timelineRef = useRef<gsap.core.Timeline | null>(null);
  const reducedRef = useRef(false);

  useEffect(() => {
    menuOpenRef.current = menuOpen;
  }, [menuOpen]);

  // The timeline is built once, at mount, while the drawer is still hidden.
  useGSAP(
    () => {
      const drawer = drawerRef.current;
      if (!drawer) return;

      const mm = gsap.matchMedia();

      mm.add(
        {
          motion: "(prefers-reduced-motion: no-preference)",
          reduced: "(prefers-reduced-motion: reduce)",
        },
        (context) => {
          const { reduced } = context.conditions as {
            motion: boolean;
            reduced: boolean;
          };
          reducedRef.current = reduced;
          if (reduced) {
            timelineRef.current = null;
            return;
          }

          const q = gsap.utils.selector(drawer);

          const tl = gsap.timeline({
            paused: true,
            defaults: { ease: "power4.inOut" },
            onReverseComplete: () => {
              drawer.style.visibility = "hidden";
              drawer.style.pointerEvents = "none";
              document.documentElement.removeAttribute("data-drawer-open");
            },
            onComplete: () => {
              gsap.set(q("[data-drawer-accent],[data-drawer-bg]"), {
                willChange: "auto",
              });
            },
          });

          tl
            .fromTo(
              q("[data-drawer-accent]"),
              { yPercent: -100 },
              { yPercent: 0, force3D: true, duration: 0.4 },
              0,
            )
            .fromTo(
              q("[data-drawer-bg]"),
              { yPercent: -100 },
              { yPercent: 0, force3D: true, duration: 0.5 },
              0.08,
            )
            .fromTo(
              q("[data-drawer-deco]"),
              { opacity: 0 },
              { opacity: 1, duration: 0.4, ease: "power2.out" },
              0.4,
            )
            .fromTo(
              q("[data-drawer-top]"),
              { y: -16, opacity: 0 },
              { y: 0, opacity: 1, duration: 0.4, ease: "power3.out" },
              0.45,
            )
            .fromTo(
              q("[data-drawer-eyebrow]"),
              { opacity: 0, x: -10 },
              { opacity: 1, x: 0, duration: 0.35, ease: "power2.out" },
              0.5,
            )
            .fromTo(
              q("[data-drawer-line]"),
              { yPercent: 100, opacity: 0 },
              {
                yPercent: 0,
                opacity: 1,
                duration: 0.55,
                stagger: 0.05,
                ease: "expo.out",
              },
              0.55,
            )
            .fromTo(
              q("[data-drawer-foot]"),
              { y: 16, opacity: 0 },
              {
                y: 0,
                opacity: 1,
                duration: 0.4,
                ease: "power3.out",
              },
              0.75,
            );

          tl.pause(0);
          timelineRef.current = tl;

          return () => {
            timelineRef.current = null;
          };
        },
      );
    },
    { scope: drawerRef },
  );

  const setMenu = useCallback((open: boolean) => {
    setMenuOpen(open);

    const drawer = drawerRef.current;
    if (!drawer) {
      document.documentElement.toggleAttribute("data-drawer-open", open);
      return;
    }

    const tl = timelineRef.current;

    if (!tl) {
      document.documentElement.toggleAttribute("data-drawer-open", open);
      drawer.style.visibility = open ? "visible" : "hidden";
      drawer.style.pointerEvents = open ? "auto" : "none";
      return;
    }

    if (open) {
      document.documentElement.setAttribute("data-drawer-open", "");
      drawer.style.visibility = "visible";
      drawer.style.pointerEvents = "auto";
      gsap.set(
        drawer.querySelectorAll("[data-drawer-accent],[data-drawer-bg]"),
        { willChange: "transform" },
      );
      tl.timeScale(1).play();
    } else {
      tl.timeScale(1.5).reverse();
    }
  }, []);

  const closeImmediate = useCallback(() => {
    setMenuOpen(false);
    document.documentElement.removeAttribute("data-drawer-open");
    const tl = timelineRef.current;
    if (tl) tl.pause(0);
    const drawer = drawerRef.current;
    if (drawer) {
      drawer.style.visibility = "hidden";
      drawer.style.pointerEvents = "none";
    }
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && menuOpenRef.current) setMenu(false);
    };
    const onResize = () => {
      if (window.innerWidth > 900 && menuOpenRef.current) setMenu(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
      document.documentElement.removeAttribute("data-drawer-open");
    };
  }, [setMenu]);

  return (
    <>
      <SiteHeader
        menuOpen={menuOpen}
        onToggleMenu={() => setMenu(!menuOpen)}
        overlayHero={overlayHero}
        locale={locale}
        switchHref={switchHref}
      />
      <MobileDrawer
        rootRef={drawerRef}
        onClose={() => setMenu(false)}
        onNavigate={closeImmediate}
        locale={locale}
        switchHref={switchHref}
      />
    </>
  );
}
