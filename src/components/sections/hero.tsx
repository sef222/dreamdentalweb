"use client";

import { useCallback, useEffect, useRef } from "react";
import Image from "next/image";
import { gsap } from "gsap";
import { Observer } from "gsap/Observer";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(Observer, ScrollTrigger, useGSAP);

type HeroPhase = "hero" | "entering" | "dismissed" | "returning";

type LockstepGeometry = {
  targetScale: number;
  mediaOrigin: string;
  startPageScale: number;
  startPageX: number;
  startPageY: number;
};

// Inset slightly (~0.04%) inside screenBoxRef so dashShutterRef overlaps cleanly with zero hairline seam
const CUTOUT_BOUNDS = {
  desktop: { L: 37.18, R: 62.82, T: 42.64, B: 71.25 },
  mobile: { L: 25.18, R: 74.68, T: 45.44, B: 63.73 },
} as const;

function applyStaticCutout(
  photoWrap: HTMLElement,
  enabled: boolean,
  isDesktop: boolean,
) {
  if (!enabled) {
    photoWrap.style.clipPath = "none";
    return;
  }
  const { L, R, T, B } = isDesktop
    ? CUTOUT_BOUNDS.desktop
    : CUTOUT_BOUNDS.mobile;
  photoWrap.style.clipPath = `polygon(evenodd, 0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, ${L}% ${B}%, ${R}% ${B}%, ${R}% ${T}%, ${L}% ${T}%, ${L}% ${B}%)`;
}

export function Hero({ locale = "en" }: { locale?: "en" | "ar" }) {
  const isAr = locale === "ar";
  const basePath = isAr ? "/ar" : "/";
  const sectionRef = useRef<HTMLElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const mediaRef = useRef<HTMLDivElement | null>(null);
  const photoWrapRef = useRef<HTMLDivElement | null>(null);
  const screenBoxRef = useRef<HTMLDivElement | null>(null);
  const dashShutterRef = useRef<HTMLDivElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const loaderRef = useRef<HTMLDivElement | null>(null);

  const phaseRef = useRef<HeroPhase>("hero");
  const reducedRef = useRef<boolean>(false);
  const geoRef = useRef<LockstepGeometry | null>(null);
  const activeTlRef = useRef<gsap.core.Timeline | null>(null);
  const lastDismissAtRef = useRef<number>(0);

  const killActiveTimeline = useCallback(() => {
    if (activeTlRef.current) {
      activeTlRef.current.kill();
      activeTlRef.current = null;
    }
  }, []);

  const setHeaderDismissed = useCallback((dismissed: boolean) => {
    const header = document.querySelector<HTMLElement>("[data-header]");
    if (!header) return;
    if (dismissed) {
      header.setAttribute("data-hero-dismissed", "");
    } else {
      header.removeAttribute("data-hero-dismissed");
    }
  }, []);

  const setScrollLocked = useCallback((locked: boolean) => {
    const val = locked ? "hidden" : "";
    document.documentElement.style.overflow = val;
    document.body.style.overflow = val;
  }, []);

  const computeLockstepGeometry = useCallback((): LockstepGeometry | null => {
    const media = mediaRef.current;
    const screenBox = screenBoxRef.current;
    if (!media || !screenBox) return null;

    const vw = document.documentElement.clientWidth;
    const vh = document.documentElement.clientHeight;
    const mediaRect = media.getBoundingClientRect();
    const screenRect = screenBox.getBoundingClientRect();
    if (screenRect.width <= 0 || screenRect.height <= 0) return null;

    const targetScale =
      Math.max(vw / screenRect.width, vh / screenRect.height) * 1.02;
    const scx = screenRect.left + screenRect.width / 2;
    const sy = screenRect.top;

    // Exact origin so (scx, sy) on media maps linearly to (vw/2, 0) at targetScale
    const ox = (scx * targetScale - vw / 2) / (targetScale - 1) - mediaRect.left;
    const oy = (sy * targetScale) / (targetScale - 1) - mediaRect.top;

    return {
      targetScale,
      mediaOrigin: `${ox}px ${oy}px`,
      startPageScale: 1 / targetScale,
      startPageX: scx - vw / 2,
      startPageY: sy,
    };
  }, []);

  const dismissImmediately = useCallback(() => {
    killActiveTimeline();
    lastDismissAtRef.current = performance.now();
    const stage = stageRef.current;
    const dashShutter = dashShutterRef.current;
    const overlay = overlayRef.current;
    const loader = loaderRef.current;
    const landing = document.querySelector<HTMLElement>("[data-landing-content]");
    phaseRef.current = "dismissed";
    setScrollLocked(false);
    setHeaderDismissed(true);
    if (loader) {
      gsap.killTweensOf(loader);
      loader.style.pointerEvents = "none";
      loader.style.display = "none";
    }
    if (stage) {
      gsap.set(stage, { opacity: 0 });
      stage.style.visibility = "hidden";
      stage.style.pointerEvents = "none";
    }
    if (dashShutter) gsap.set(dashShutter, { yPercent: -100, opacity: 1, force3D: true });
    if (overlay) gsap.set(overlay, { opacity: 0, y: -16, force3D: true });
    if (landing) {
      gsap.set(landing, {
        clearProps: "opacity,transform,transformOrigin,willChange",
      });
    }
    requestAnimationFrame(() => ScrollTrigger.refresh());
  }, [killActiveTimeline, setHeaderDismissed, setScrollLocked]);

  const navigateFromHero = useCallback(
    (targetId: string) => {
      const targetEl = document.getElementById(targetId);
      if (!targetEl || reducedRef.current) {
        dismissImmediately();
        return;
      }

      const stage = stageRef.current;
      const media = mediaRef.current;
      const photoWrap = photoWrapRef.current;
      const dashShutter = dashShutterRef.current;
      const overlay = overlayRef.current;
      const loader = loaderRef.current;
      if (!stage || !media || !photoWrap || !overlay) {
        dismissImmediately();
        return;
      }

      killActiveTimeline();
      lastDismissAtRef.current = performance.now();
      phaseRef.current = "entering";

      if (loader) {
        gsap.killTweensOf(loader);
        loader.style.pointerEvents = "none";
        loader.style.display = "none";
      }

      setScrollLocked(false);

      const targetTop = Math.max(
        0,
        window.scrollY + targetEl.getBoundingClientRect().top - 86,
      );
      window.scrollTo({ top: targetTop, behavior: "instant" });
      window.history.pushState(null, "", `${basePath}#${targetId}`);

      // Flatten hero into a single opaque layer (zero clip-path/alpha seam)
      applyStaticCutout(photoWrap, false, window.innerWidth >= 768);
      if (dashShutter) gsap.set(dashShutter, { opacity: 0 });

      const reveals = targetEl.querySelectorAll("[data-r]");
      if (reveals.length > 0) {
        gsap.set(reveals, { opacity: 1, y: 0 });
      }
      gsap.set(targetEl, {
        y: 16,
        opacity: 1,
        force3D: true,
        willChange: "transform",
      });
      gsap.set(media, { transformOrigin: "50% 50%", force3D: true });

      const tl = gsap.timeline({
        onComplete: () => {
          activeTlRef.current = null;
          phaseRef.current = "dismissed";
          stage.style.visibility = "hidden";
          stage.style.pointerEvents = "none";
          applyStaticCutout(photoWrap, true, window.innerWidth >= 768);
          if (dashShutter) {
            gsap.set(dashShutter, { yPercent: -100, opacity: 1, force3D: true });
          }
          gsap.set(media, { scale: 1, force3D: true });
          gsap.set(targetEl, { clearProps: "opacity,transform,willChange" });
          setHeaderDismissed(true);
          requestAnimationFrame(() => ScrollTrigger.refresh());
        },
      });

      tl.to(
        overlay,
        {
          opacity: 0,
          y: -10,
          force3D: true,
          duration: 0.18,
          ease: "power2.out",
        },
        0,
      )
        .to(
          media,
          {
            scale: 1.04,
            force3D: true,
            duration: 0.38,
            ease: "power2.inOut",
          },
          0,
        )
        .to(
          stage,
          {
            opacity: 0,
            duration: 0.36,
            ease: "power2.inOut",
          },
          0.02,
        )
        .to(
          targetEl,
          {
            y: 0,
            force3D: true,
            duration: 0.4,
            ease: "power3.out",
          },
          0.06,
        );

      activeTlRef.current = tl;
    },
    [basePath, dismissImmediately, killActiveTimeline, setHeaderDismissed, setScrollLocked],
  );

  const enterLanding = useCallback(() => {
    if (reducedRef.current || phaseRef.current !== "hero") return;

    const stage = stageRef.current;
    const media = mediaRef.current;
    const photoWrap = photoWrapRef.current;
    const dashShutter = dashShutterRef.current;
    const overlay = overlayRef.current;
    const landing = document.querySelector<HTMLElement>("[data-landing-content]");
    if (!stage || !media || !photoWrap || !dashShutter || !overlay) return;

    let geo = geoRef.current;
    if (!geo) {
      gsap.set(media, { scale: 1, force3D: true });
      geo = computeLockstepGeometry();
      if (!geo) return;
      geoRef.current = geo;
    }

    killActiveTimeline();
    phaseRef.current = "entering";
    setScrollLocked(true);

    applyStaticCutout(photoWrap, true, window.innerWidth >= 768);
    gsap.set(stage, { opacity: 1 });
    gsap.set(media, { scale: 1, transformOrigin: geo.mediaOrigin, force3D: true });
    gsap.set(dashShutter, { yPercent: 0, opacity: 1, force3D: true });

    if (landing) {
      gsap.set(landing, {
        transformOrigin: "50% 0px",
        scale: geo.startPageScale,
        x: geo.startPageX,
        y: geo.startPageY,
        opacity: 1,
        force3D: true,
        willChange: "transform",
      });
    }

    const tl = gsap.timeline({
      onComplete: () => {
        activeTlRef.current = null;
        phaseRef.current = "dismissed";
        stage.style.visibility = "hidden";
        stage.style.pointerEvents = "none";
        if (landing) {
          gsap.set(landing, {
            clearProps: "opacity,transform,transformOrigin,willChange",
          });
        }
        setHeaderDismissed(true);
        setScrollLocked(false);
        window.scrollTo({ top: 0, behavior: "instant" });
        ScrollTrigger.refresh();
      },
    });

    tl.to(
      overlay,
      {
        opacity: 0,
        y: -16,
        force3D: true,
        duration: 0.22,
        ease: "power2.out",
      },
      0,
    )
      .to(
        media,
        {
          scale: geo.targetScale,
          force3D: true,
          duration: 1.0,
          ease: "power2.inOut",
        },
        0,
      )
      // Pure GPU yPercent shutter swipe inside MacBook bezel BEFORE mid-zoom (zero clipPath repaints)
      .to(
        dashShutter,
        {
          yPercent: -100,
          force3D: true,
          duration: 0.38,
          ease: "power2.inOut",
        },
        0.1,
      );

    if (landing) {
      // Exact same duration & ease as mediaRef for 1:1 mathematical lockstep
      tl.to(
        landing,
        {
          scale: 1,
          x: 0,
          y: 0,
          force3D: true,
          duration: 1.0,
          ease: "power2.inOut",
        },
        0,
      );
    }
    activeTlRef.current = tl;
  }, [computeLockstepGeometry, killActiveTimeline, setHeaderDismissed, setScrollLocked]);

  const returnToHero = useCallback(() => {
    if (reducedRef.current || phaseRef.current !== "dismissed") return;
    if (window.scrollY > 2) return;
    if (performance.now() - lastDismissAtRef.current < 450) return;

    const stage = stageRef.current;
    const media = mediaRef.current;
    const photoWrap = photoWrapRef.current;
    const dashShutter = dashShutterRef.current;
    const overlay = overlayRef.current;
    const landing = document.querySelector<HTMLElement>("[data-landing-content]");
    if (!stage || !media || !photoWrap || !dashShutter || !overlay) return;

    let geo = geoRef.current;
    if (!geo) {
      stage.style.visibility = "hidden";
      gsap.set(media, { scale: 1, force3D: true });
      geo = computeLockstepGeometry();
      if (!geo) return;
      geoRef.current = geo;
    }

    killActiveTimeline();
    phaseRef.current = "returning";
    setScrollLocked(true);
    setHeaderDismissed(false);

    applyStaticCutout(photoWrap, true, window.innerWidth >= 768);
    stage.style.visibility = "visible";
    stage.style.pointerEvents = "auto";
    gsap.set(stage, { opacity: 1 });
    gsap.set(media, {
      scale: geo.targetScale,
      transformOrigin: geo.mediaOrigin,
      force3D: true,
    });
    gsap.set(dashShutter, { yPercent: -100, opacity: 1, force3D: true });
    gsap.set(overlay, { opacity: 0, y: -16, force3D: true });

    if (landing) {
      gsap.set(landing, {
        transformOrigin: "50% 0px",
        scale: 1,
        x: 0,
        y: 0,
        opacity: 1,
        force3D: true,
        willChange: "transform",
      });
    }

    const tl = gsap.timeline({
      onComplete: () => {
        activeTlRef.current = null;
        phaseRef.current = "hero";
        if (landing) {
          gsap.set(landing, {
            clearProps: "opacity,transform,transformOrigin,willChange",
          });
        }
        if (window.location.hash) {
          window.history.replaceState(
            null,
            "",
            window.location.pathname + window.location.search,
          );
        }
      },
    });

    tl.to(
      media,
      {
        scale: 1,
        force3D: true,
        duration: 0.85,
        ease: "power2.inOut",
      },
      0,
    )
      .to(
        dashShutter,
        {
          yPercent: 0,
          force3D: true,
          duration: 0.38,
          ease: "power2.inOut",
        },
        0.3,
      )
      .to(
        overlay,
        {
          opacity: 1,
          y: 0,
          force3D: true,
          duration: 0.32,
          ease: "power2.out",
        },
        0.53,
      );

    if (landing) {
      tl.to(
        landing,
        {
          scale: geo.startPageScale,
          x: geo.startPageX,
          y: geo.startPageY,
          force3D: true,
          duration: 0.85,
          ease: "power2.inOut",
        },
        0,
      );
    }
    activeTlRef.current = tl;
  }, [computeLockstepGeometry, killActiveTimeline, setHeaderDismissed, setScrollLocked]);

  useGSAP(
    () => {
      const stage = stageRef.current;
      const media = mediaRef.current;
      const photoWrap = photoWrapRef.current;
      const dashShutter = dashShutterRef.current;
      const overlay = overlayRef.current;
      const loader = loaderRef.current;
      if (!stage || !media || !photoWrap || !dashShutter || !overlay) return;

      const waitForImg = (img: HTMLImageElement): Promise<void> =>
        new Promise((resolve) => {
          const finish = () => {
            if (typeof img.decode === "function") {
              img.decode().catch(() => {}).finally(resolve);
            } else {
              resolve();
            }
          };
          if (img.complete && img.naturalWidth > 0) {
            finish();
          } else {
            img.addEventListener("load", finish, { once: true });
            img.addEventListener("error", () => resolve(), { once: true });
          }
        });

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
            phaseRef.current = "dismissed";
            setScrollLocked(false);
            setHeaderDismissed(true);
            if (loader) {
              loader.style.pointerEvents = "none";
              loader.style.display = "none";
            }
            stage.style.visibility = "visible";
            stage.style.pointerEvents = "auto";
            gsap.set(stage, { opacity: 1 });
            gsap.set(media, { scale: 1, clearProps: "transformOrigin" });
            applyStaticCutout(photoWrap, false, window.innerWidth >= 768);
            gsap.set(dashShutter, { yPercent: 0 });
            gsap.set(overlay, { opacity: 1, y: 0 });
            return;
          }

          gsap.set(media, { scale: 1, force3D: true });
          applyStaticCutout(photoWrap, true, window.innerWidth >= 768);

          // Pre-compute geometry on mount so first scroll/return has zero layout flush
          geoRef.current = computeLockstepGeometry();

          // If arriving with a URL hash (e.g. /#workflow), start dismissed without skipping Observer setup
          let loaderTimer: ReturnType<typeof setTimeout> | null = null;
          let cancelled = false;

          if (window.location.hash) {
            dismissImmediately();
          } else {
            phaseRef.current = "hero";
            setScrollLocked(true);
            setHeaderDismissed(false);
            stage.style.visibility = "visible";
            stage.style.pointerEvents = "auto";
            gsap.set(stage, { opacity: 1 });
            gsap.set(dashShutter, { yPercent: 0, opacity: 1, force3D: true });
            gsap.set(overlay, { opacity: 1, y: 0, force3D: true });

            if (loader) {
              const activeImgs = Array.from(
                media.querySelectorAll<HTMLImageElement>("img"),
              ).filter((img) => {
                const isDesktop = window.innerWidth >= 768;
                const src = img.getAttribute("src") || "";
                if (src.includes("hero-desktop")) return isDesktop;
                if (src.includes("hero-mobile")) return !isDesktop;
                return true;
              });

              const revealHero = () => {
                if (cancelled) return;
                if (loaderTimer) {
                  clearTimeout(loaderTimer);
                  loaderTimer = null;
                }
                if (phaseRef.current === "hero") {
                  gsap.set(media, { scale: 1, force3D: true });
                  geoRef.current = computeLockstepGeometry();
                }
                loader.style.pointerEvents = "none";
                gsap.to(loader, {
                  opacity: 0,
                  duration: 0.38,
                  ease: "power2.out",
                  onComplete: () => {
                    loader.style.display = "none";
                  },
                });
              };

              loaderTimer = setTimeout(revealHero, 1500);
              Promise.all(activeImgs.map(waitForImg)).then(revealHero);
            }
          }

          let resizeTimer: ReturnType<typeof setTimeout> | null = null;
          const onResize = () => {
            if (resizeTimer) clearTimeout(resizeTimer);
            resizeTimer = setTimeout(() => {
              const isDesktop = window.innerWidth >= 768;
              applyStaticCutout(photoWrap, true, isDesktop);
              if (phaseRef.current === "hero") {
                gsap.set(media, { scale: 1, force3D: true });
                geoRef.current = computeLockstepGeometry();
              } else {
                geoRef.current = null;
              }
            }, 120);
          };

          const isDrawerOpen = () =>
            document.documentElement.hasAttribute("data-drawer-open");

          // Unified intent observer: wheelSpeed: -1 aligns wheel-down and touch-swipe-up to onUp
          const obs = Observer.create({
            target: window,
            type: "wheel,touch",
            wheelSpeed: -1,
            tolerance: 12,
            onUp: () => {
              if (isDrawerOpen()) return;
              if (phaseRef.current === "hero") {
                enterLanding();
              }
            },
            onDown: () => {
              if (isDrawerOpen()) return;
              if (phaseRef.current === "dismissed" && window.scrollY <= 2) {
                returnToHero();
              }
            },
          });

          const onKeyDown = (e: KeyboardEvent) => {
            if (isDrawerOpen()) return;
            if (
              phaseRef.current === "hero" &&
              (e.key === "ArrowDown" || e.key === "PageDown" || e.key === " ")
            ) {
              e.preventDefault();
              enterLanding();
            } else if (
              phaseRef.current === "dismissed" &&
              window.scrollY <= 2 &&
              (e.key === "ArrowUp" || e.key === "PageUp")
            ) {
              e.preventDefault();
              returnToHero();
            }
          };

          const onHeaderLinkClick = (e: MouseEvent) => {
            const target = e.target as HTMLElement | null;
            const anchor = target?.closest<HTMLAnchorElement>(
              "[data-header] a[href*='#'], [data-drawer] a[href*='#']",
            );
            if (anchor && phaseRef.current !== "dismissed") {
              const hash = anchor.getAttribute("href")?.split("#")[1];
              if (hash && document.getElementById(hash) && !reducedRef.current) {
                e.preventDefault();
                navigateFromHero(hash);
              } else {
                dismissImmediately();
              }
            }
          };

          const onHashChange = () => {
            if (window.location.hash && phaseRef.current !== "dismissed") {
              dismissImmediately();
            }
          };

          window.addEventListener("resize", onResize);
          window.addEventListener("keydown", onKeyDown);
          document.addEventListener("click", onHeaderLinkClick, true);
          window.addEventListener("hashchange", onHashChange);

          return () => {
            cancelled = true;
            if (loaderTimer) clearTimeout(loaderTimer);
            if (loader) gsap.killTweensOf(loader);
            killActiveTimeline();
            obs.kill();
            if (resizeTimer) clearTimeout(resizeTimer);
            window.removeEventListener("resize", onResize);
            window.removeEventListener("keydown", onKeyDown);
            document.removeEventListener("click", onHeaderLinkClick, true);
            window.removeEventListener("hashchange", onHashChange);
            setScrollLocked(false);
            setHeaderDismissed(false);
          };
        },
      );
    },
    { scope: sectionRef },
  );

  // Safety cleanup on unmount (e.g., navigating to /contact)
  useEffect(() => {
    return () => {
      killActiveTimeline();
      setScrollLocked(false);
      setHeaderDismissed(false);
    };
  }, [killActiveTimeline, setHeaderDismissed, setScrollLocked]);

  return (
    <section
      id="top"
      ref={sectionRef}
      data-hero=""
      className="relative w-full bg-transparent"
    >
      <div
        ref={stageRef}
        className="fixed inset-0 z-30 flex items-center justify-center h-[100svh] w-full overflow-hidden bg-transparent motion-reduce:relative motion-reduce:inset-auto motion-reduce:h-[88svh]"
      >
        {/* Aspect-locked 4K Hero Canvas with static screen cutout */}
        <div
          ref={mediaRef}
          className="relative shrink-0 w-[max(100vw,56.25svh)] h-[max(100svh,177.78vw)] md:w-[max(100vw,177.78svh)] md:h-[max(100svh,56.25vw)] will-change-transform [backface-visibility:hidden]"
        >
          <div
            ref={photoWrapRef}
            className="absolute inset-0 w-full h-full bg-[#F6F4EF]"
          >
            <Image
              src="/hero/hero-desktop.jpg"
              alt="Minimalist ivory-white dental clinic desk with a silver MacBook Pro displaying the Dream Dental clinical dashboard"
              fill
              priority
              unoptimized
              sizes="100vw"
              className="hidden md:block object-cover object-center select-none"
            />
            <Image
              src="/hero/hero-mobile.jpg"
              alt="Minimalist ivory-white dental clinic desk with a silver MacBook Pro displaying the Dream Dental clinical dashboard"
              fill
              priority
              unoptimized
              sizes="100vw"
              className="block md:hidden object-cover object-center select-none"
            />
          </div>

          {/* Pixel-locked screen container holding the pure-GPU dashboard shutter + camera notch */}
          <div
            ref={screenBoxRef}
            className="absolute left-[25.139%] top-[45.391%] w-[49.583%] h-[18.385%] rounded-t-[2px] md:left-[37.135%] md:top-[42.593%] md:w-[25.729%] md:h-[28.704%] md:rounded-t-[3px] overflow-hidden pointer-events-none"
          >
            <div
              ref={dashShutterRef}
              className="absolute inset-0 bg-[#111B1D] will-change-transform [backface-visibility:hidden]"
            >
              <Image
                src={isAr ? "/hero/dashboard-screen-ar.png" : "/hero/dashboard-screen.jpg"}
                alt=""
                fill
                priority
                unoptimized
                sizes="50vw"
                className="object-contain select-none"
              />
            </div>

            {/* MacBook camera notch above the shutter */}
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[10.5%] h-[2.4%] bg-[#0c0d0e] rounded-b-[2px] z-10" />
          </div>
        </div>

        {/* Restrained Editorial Title & Interactive Scroll Cue in Unobstructed Negative Space */}
        <div
          ref={overlayRef}
          className="absolute inset-0 z-10 flex flex-col justify-between h-full w-full pointer-events-none select-none will-change-[transform,opacity] px-4 sm:px-8 pt-24 sm:pt-28 lg:pt-32 pb-7 sm:pb-9"
        >
          <div className="flex flex-col items-center text-center max-w-3xl mx-auto">
            <span
              data-r=""
              className="text-[11px] sm:text-xs font-semibold tracking-[0.26em] text-[#2F6F6A] uppercase mb-2.5 sm:mb-3.5 font-mono"
            >
              {isAr ? "دريم دينتال" : "DREAM DENTAL"}
            </span>
            <h1
              data-r=""
              className="text-4xl sm:text-6xl lg:text-7xl font-normal font-serif tracking-tight text-[#18252B] leading-[1.03] text-balance"
            >
              {isAr ? (
                <>
                  العيادة،{" "}
                  <span className="italic text-[#2F6F6A]">مترابطة.</span>
                </>
              ) : (
                <>
                  The clinic,{" "}
                  <span className="italic text-[#2F6F6A]">connected.</span>
                </>
              )}
            </h1>
          </div>

          <div className="flex justify-center">
            <button
              type="button"
              data-r=""
              onClick={enterLanding}
              className="pointer-events-auto cursor-pointer group flex flex-col items-center gap-2 text-[#5F696B] hover:text-[#18252B] transition-colors bg-transparent border-0 p-2"
              aria-label={isAr ? "مرّر لاستكشاف دريم دينتال" : "Scroll to explore Dream Dental"}
            >
              <span className="text-[11px] font-mono uppercase tracking-[0.22em]">
                {isAr ? "مرّر للاستكشاف" : "Scroll to explore"}
              </span>
              <span className="block w-px h-6 bg-[#18252B]/25 group-hover:h-8 group-hover:bg-[#2F6F6A] transition-all duration-300" />
            </button>
          </div>
        </div>
      </div>

      {/* Editorial loading cover preventing pre-decode/hydration flashes */}
      <div
        ref={loaderRef}
        aria-hidden="true"
        className="fixed inset-0 z-[60] flex flex-col items-center justify-center gap-4 bg-[#F6F4EF] pointer-events-auto motion-reduce:hidden"
      >
        <Image
          src="/dreamdental-wordmark.svg"
          alt="dreamdental"
          height={144}
          width={638}
          priority
          className="h-[26px] sm:h-[30px] w-auto block opacity-90 select-none"
        />
        <span className="block w-14 h-px bg-[#2F6F6A]/30 animate-pulse" />
      </div>
    </section>
  );
}
