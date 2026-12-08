"use client";

import { useCallback, useEffect, useRef } from "react";
import Image from "next/image";
import { gsap } from "gsap";
import { Observer } from "gsap/Observer";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(Observer, ScrollTrigger, useGSAP);

type HeroPhase = "hero" | "entering" | "dismissed" | "returning";

export function Hero() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const mediaRef = useRef<HTMLDivElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);

  const phaseRef = useRef<HeroPhase>("hero");
  const reducedRef = useRef<boolean>(false);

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

  const dismissImmediately = useCallback(() => {
    const stage = stageRef.current;
    const overlay = overlayRef.current;
    const landing = document.querySelector<HTMLElement>("[data-landing-content]");
    phaseRef.current = "dismissed";
    setScrollLocked(false);
    setHeaderDismissed(true);
    if (stage) {
      stage.style.visibility = "hidden";
      stage.style.pointerEvents = "none";
      gsap.set(stage, { opacity: 0 });
    }
    if (overlay) gsap.set(overlay, { opacity: 0, y: -16, force3D: true });
    if (landing) gsap.set(landing, { clearProps: "opacity,transform,willChange" });
    ScrollTrigger.refresh();
  }, [setHeaderDismissed, setScrollLocked]);

  const enterLanding = useCallback(() => {
    if (reducedRef.current || phaseRef.current !== "hero") return;

    const stage = stageRef.current;
    const media = mediaRef.current;
    const overlay = overlayRef.current;
    const landing = document.querySelector<HTMLElement>("[data-landing-content]");
    if (!stage || !media || !overlay) return;

    phaseRef.current = "entering";
    setScrollLocked(true);

    const isDesktop = window.innerWidth >= 768;
    const transformOrigin = isDesktop ? "50% 56.94%" : "49.93% 54.58%";
    const targetScale = isDesktop ? 4.3 : 5.9;

    gsap.set(media, { transformOrigin, force3D: true });

    if (landing) {
      gsap.set(landing, {
        opacity: 0,
        y: 18,
        force3D: true,
        willChange: "transform, opacity",
      });
    }

    const tl = gsap.timeline({
      onComplete: () => {
        phaseRef.current = "dismissed";
        stage.style.visibility = "hidden";
        stage.style.pointerEvents = "none";
        if (landing) {
          gsap.set(landing, { clearProps: "opacity,transform,willChange" });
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
        duration: 0.26,
        ease: "power2.out",
      },
      0,
    )
      .to(
        media,
        {
          scale: targetScale,
          force3D: true,
          duration: 1.05,
          ease: "power3.inOut",
        },
        0,
      )
      .to(
        stage,
        {
          opacity: 0,
          duration: 0.47,
          ease: "power2.inOut",
        },
        0.58,
      );

    if (landing) {
      tl.to(
        landing,
        {
          opacity: 1,
          y: 0,
          force3D: true,
          duration: 0.49,
          ease: "power3.out",
        },
        0.66,
      );
    }
  }, [setHeaderDismissed, setScrollLocked]);

  const returnToHero = useCallback(() => {
    if (reducedRef.current || phaseRef.current !== "dismissed") return;
    if (window.scrollY > 2) return;

    const stage = stageRef.current;
    const media = mediaRef.current;
    const overlay = overlayRef.current;
    if (!stage || !media || !overlay) return;

    phaseRef.current = "returning";
    setScrollLocked(true);
    setHeaderDismissed(false);

    const isDesktop = window.innerWidth >= 768;
    const transformOrigin = isDesktop ? "50% 56.94%" : "49.93% 54.58%";
    const startScale = isDesktop ? 4.3 : 5.9;

    stage.style.visibility = "visible";
    stage.style.pointerEvents = "auto";
    gsap.set(stage, { opacity: 0 });
    gsap.set(media, { scale: startScale, transformOrigin, force3D: true });
    gsap.set(overlay, { opacity: 0, y: -16, force3D: true });

    const tl = gsap.timeline({
      onComplete: () => {
        phaseRef.current = "hero";
      },
    });

    tl.to(
      stage,
      {
        opacity: 1,
        duration: 0.34,
        ease: "power2.out",
      },
      0,
    )
      .to(
        media,
        {
          scale: 1,
          force3D: true,
          duration: 0.85,
          ease: "power3.out",
        },
        0,
      )
      .to(
        overlay,
        {
          opacity: 1,
          y: 0,
          force3D: true,
          duration: 0.36,
          ease: "power2.out",
        },
        0.48,
      );
  }, [setHeaderDismissed, setScrollLocked]);

  useGSAP(
    () => {
      const stage = stageRef.current;
      const media = mediaRef.current;
      const overlay = overlayRef.current;
      if (!stage || !media || !overlay) return;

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
            transformOrigin:
              window.innerWidth >= 768 ? "50% 56.94%" : "49.93% 54.58%",
          });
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
      className="relative w-full bg-[#F6F4EF]"
    >
      <div
        ref={stageRef}
        className="fixed inset-0 z-30 h-[100svh] w-full overflow-hidden bg-[#F6F4EF] will-change-[opacity] motion-reduce:relative motion-reduce:inset-auto motion-reduce:h-[88svh]"
      >
        {/* True 4K Dedicated Desktop & Mobile Editorial Photography */}
        <div
          ref={mediaRef}
          className="absolute inset-0 w-full h-full will-change-transform"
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

        {/* Restrained Editorial Title & Interactive Scroll Cue in Unobstructed Negative Space */}
        <div
          ref={overlayRef}
          className="relative z-10 flex flex-col justify-between h-full w-full pointer-events-none select-none will-change-[transform,opacity] px-4 sm:px-8 pt-24 sm:pt-28 lg:pt-32 pb-7 sm:pb-9"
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
