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

const SCREEN_BOUNDS = {
  desktop: { L: 37.135, R: 62.864, T: 42.593, B: 71.297 },
  mobile: { L: 25.139, R: 74.722, T: 45.391, B: 63.776 },
} as const;

function applyScreenCutout(
  photoWrap: HTMLElement,
  progress: number,
  isDesktop: boolean,
) {
  if (progress <= 0.001) {
    photoWrap.style.clipPath = "none";
    return;
  }
  const { L, R, T, B } = isDesktop
    ? SCREEN_BOUNDS.desktop
    : SCREEN_BOUNDS.mobile;
  const clamped = Math.min(1, Math.max(0, progress));
  const Y = B - (B - T) * clamped;
  photoWrap.style.clipPath = `polygon(evenodd, 0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, ${L}% ${B}%, ${R}% ${B}%, ${R}% ${Y}%, ${L}% ${Y}%, ${L}% ${B}%)`;
}

export function Hero() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const mediaRef = useRef<HTMLDivElement | null>(null);
  const photoWrapRef = useRef<HTMLDivElement | null>(null);
  const screenBoxRef = useRef<HTMLDivElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);

  const phaseRef = useRef<HeroPhase>("hero");
  const reducedRef = useRef<boolean>(false);
  const geoRef = useRef<LockstepGeometry | null>(null);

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

    const vw = window.innerWidth;
    const vh = window.innerHeight;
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
    const stage = stageRef.current;
    const photoWrap = photoWrapRef.current;
    const overlay = overlayRef.current;
    const landing = document.querySelector<HTMLElement>("[data-landing-content]");
    phaseRef.current = "dismissed";
    setScrollLocked(false);
    setHeaderDismissed(true);
    if (stage) {
      gsap.set(stage, { opacity: 0 });
      stage.style.visibility = "hidden";
      stage.style.pointerEvents = "none";
    }
    if (photoWrap) {
      applyScreenCutout(photoWrap, 1, window.innerWidth >= 768);
    }
    if (overlay) gsap.set(overlay, { opacity: 0, y: -16, force3D: true });
    if (landing) {
      gsap.set(landing, {
        clearProps: "opacity,transform,transformOrigin,willChange",
      });
    }
    ScrollTrigger.refresh();
  }, [setHeaderDismissed, setScrollLocked]);

  const enterLanding = useCallback(() => {
    if (reducedRef.current || phaseRef.current !== "hero") return;

    const stage = stageRef.current;
    const media = mediaRef.current;
    const photoWrap = photoWrapRef.current;
    const overlay = overlayRef.current;
    const landing = document.querySelector<HTMLElement>("[data-landing-content]");
    if (!stage || !media || !photoWrap || !overlay) return;

    // Measure exact 1:1 lockstep geometry while media is at scale: 1
    gsap.set(media, { scale: 1, force3D: true });
    const geo = computeLockstepGeometry();
    if (!geo) return;
    geoRef.current = geo;

    phaseRef.current = "entering";
    setScrollLocked(true);

    const isDesktop = window.innerWidth >= 768;

    gsap.set(stage, { opacity: 1 });
    gsap.set(media, { scale: 1, transformOrigin: geo.mediaOrigin, force3D: true });
    applyScreenCutout(photoWrap, 0, isDesktop);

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

    const portal = { p: 0 };

    const tl = gsap.timeline({
      onComplete: () => {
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
          duration: 1.05,
          ease: "power3.inOut",
        },
        0,
      )
      // Swipe-up transparent cutout inside MacBook bezel BEFORE mid-zoom
      .to(
        portal,
        {
          p: 1,
          duration: 0.4,
          ease: "power3.inOut",
          onUpdate: () => applyScreenCutout(photoWrap, portal.p, isDesktop),
        },
        0.12,
      );

    if (landing) {
      // Exact same duration & ease so pageScale(u) / mediaScale(u) stays 1:1 on every frame
      tl.to(
        landing,
        {
          scale: 1,
          x: 0,
          y: 0,
          force3D: true,
          duration: 1.05,
          ease: "power3.inOut",
        },
        0,
      );
    }
  }, [computeLockstepGeometry, setHeaderDismissed, setScrollLocked]);

  const returnToHero = useCallback(() => {
    if (reducedRef.current || phaseRef.current !== "dismissed") return;
    if (window.scrollY > 2) return;

    const stage = stageRef.current;
    const media = mediaRef.current;
    const photoWrap = photoWrapRef.current;
    const overlay = overlayRef.current;
    const landing = document.querySelector<HTMLElement>("[data-landing-content]");
    if (!stage || !media || !photoWrap || !overlay) return;

    const isDesktop = window.innerWidth >= 768;

    let geo = geoRef.current;
    if (!geo) {
      stage.style.visibility = "hidden";
      gsap.set(media, { scale: 1, force3D: true });
      geo = computeLockstepGeometry();
      if (!geo) return;
      geoRef.current = geo;
    }

    phaseRef.current = "returning";
    setScrollLocked(true);
    setHeaderDismissed(false);

    stage.style.visibility = "visible";
    stage.style.pointerEvents = "auto";
    gsap.set(stage, { opacity: 1 });
    gsap.set(media, {
      scale: geo.targetScale,
      transformOrigin: geo.mediaOrigin,
      force3D: true,
    });
    applyScreenCutout(photoWrap, 1, isDesktop);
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

    const portal = { p: 1 };

    const tl = gsap.timeline({
      onComplete: () => {
        phaseRef.current = "hero";
        applyScreenCutout(photoWrap, 0, isDesktop);
        if (landing) {
          gsap.set(landing, {
            clearProps: "opacity,transform,transformOrigin,willChange",
          });
        }
      },
    });

    tl.to(
      media,
      {
        scale: 1,
        force3D: true,
        duration: 0.9,
        ease: "power3.out",
      },
      0,
    )
      .to(
        portal,
        {
          p: 0,
          duration: 0.4,
          ease: "power3.inOut",
          onUpdate: () => applyScreenCutout(photoWrap, portal.p, isDesktop),
        },
        0.34,
      )
      .to(
        overlay,
        {
          opacity: 1,
          y: 0,
          force3D: true,
          duration: 0.35,
          ease: "power2.out",
        },
        0.55,
      );

    if (landing) {
      tl.to(
        landing,
        {
          scale: geo.startPageScale,
          x: geo.startPageX,
          y: geo.startPageY,
          force3D: true,
          duration: 0.9,
          ease: "power3.out",
        },
        0,
      );
    }
  }, [computeLockstepGeometry, setHeaderDismissed, setScrollLocked]);

  useGSAP(
    () => {
      const stage = stageRef.current;
      const media = mediaRef.current;
      const photoWrap = photoWrapRef.current;
      const overlay = overlayRef.current;
      if (!stage || !media || !photoWrap || !overlay) return;

      // Pre-decode active 4K hero texture onto the GPU before first scroll
      const imgs = media.querySelectorAll<HTMLImageElement>("img");
      imgs.forEach((img) => {
        if (img.offsetParent !== null) {
          img.decode?.().catch(() => {});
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
            stage.style.visibility = "visible";
            stage.style.pointerEvents = "auto";
            gsap.set(stage, { opacity: 1 });
            gsap.set(media, { scale: 1, clearProps: "transformOrigin" });
            applyScreenCutout(photoWrap, 0, window.innerWidth >= 768);
            gsap.set(overlay, { opacity: 1, y: 0 });
            return;
          }

          // If arriving with a URL hash (e.g. /#workflow), skip directly to landing content
          if (window.location.hash) {
            dismissImmediately();
            return;
          }

          phaseRef.current = "hero";
          setScrollLocked(true);
          setHeaderDismissed(false);
          stage.style.visibility = "visible";
          stage.style.pointerEvents = "auto";
          gsap.set(stage, { opacity: 1 });
          gsap.set(media, {
            scale: 1,
            force3D: true,
          });
          applyScreenCutout(photoWrap, 0, window.innerWidth >= 768);
          gsap.set(overlay, { opacity: 1, y: 0, force3D: true });

          // Unified intent observer: wheelSpeed: -1 aligns wheel-down and touch-swipe-up to onUp
          const obs = Observer.create({
            target: window,
            type: "wheel,touch",
            wheelSpeed: -1,
            tolerance: 12,
            onUp: () => {
              if (phaseRef.current === "hero") {
                enterLanding();
              }
            },
            onDown: () => {
              if (phaseRef.current === "dismissed" && window.scrollY <= 2) {
                returnToHero();
              }
            },
          });

          const onKeyDown = (e: KeyboardEvent) => {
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
              "[data-header] a[href*='#']",
            );
            if (anchor && phaseRef.current !== "dismissed") {
              dismissImmediately();
            }
          };

          const onHashChange = () => {
            if (window.location.hash && phaseRef.current !== "dismissed") {
              dismissImmediately();
            }
          };

          window.addEventListener("keydown", onKeyDown);
          document.addEventListener("click", onHeaderLinkClick);
          window.addEventListener("hashchange", onHashChange);

          return () => {
            obs.kill();
            window.removeEventListener("keydown", onKeyDown);
            document.removeEventListener("click", onHeaderLinkClick);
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
      setScrollLocked(false);
      setHeaderDismissed(false);
    };
  }, [setHeaderDismissed, setScrollLocked]);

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
        {/* Aspect-locked 4K Hero Canvas so the transparent screen cutout stays pixel-aligned at every viewport */}
        <div
          ref={mediaRef}
          className="relative shrink-0 w-[max(100vw,56.25svh)] h-[max(100svh,177.78vw)] md:w-[max(100vw,177.78svh)] md:h-[max(100svh,56.25vw)] will-change-transform"
        >
          <div ref={photoWrapRef} className="absolute inset-0 w-full h-full">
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

          {/* Pixel-locked screen bounds overlay for runtime lockstep math + MacBook camera notch */}
          <div
            ref={screenBoxRef}
            className="absolute left-[25.139%] top-[45.391%] w-[49.583%] h-[18.385%] md:left-[37.135%] md:top-[42.593%] md:w-[25.729%] md:h-[28.704%] pointer-events-none"
          >
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[10.5%] h-[2.4%] bg-[#0c0d0e] rounded-b-[2px]" />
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
              DREAM DENTAL
            </span>
            <h1
              data-r=""
              className="text-4xl sm:text-6xl lg:text-7xl font-normal font-serif tracking-tight text-[#18252B] leading-[1.03] text-balance"
            >
              The clinic,{" "}
              <span className="italic text-[#2F6F6A]">connected.</span>
            </h1>
          </div>

          <div className="flex justify-center">
            <button
              type="button"
              data-r=""
              onClick={enterLanding}
              className="pointer-events-auto cursor-pointer group flex flex-col items-center gap-2 text-[#5F696B] hover:text-[#18252B] transition-colors bg-transparent border-0 p-2"
              aria-label="Scroll to explore Dream Dental"
            >
              <span className="text-[11px] font-mono uppercase tracking-[0.22em]">
                Scroll to explore
              </span>
              <span className="block w-px h-6 bg-[#18252B]/25 group-hover:h-8 group-hover:bg-[#2F6F6A] transition-all duration-300" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
