import {
  useEffect,
  useLayoutEffect,
  useRef,
  useCallback,
  type RefObject,
} from "react";
import gsap from "gsap";
import DecryptedText from "./DecryptedText";
import JosMarsalaLogo from "./JosMarsalaLogo";
import { DECRYPTED_NAV } from "./config/decryptedTextPresets";
import { useAppShell } from "./context/AppShellContext";
import { useLang } from "./context/LanguageContext";
import { useSectionNavigation } from "./hooks/useSectionNavigation";
import { PROFILE_PHOTO_URL } from "./config/profile";
import "./AboutSidebar.css";

const portraitImg = PROFILE_PHOTO_URL;

interface AboutSidebarProps {
  isOpen: boolean;
  onClose: () => void;
  navbarRef?: RefObject<HTMLElement | null>;
  mainRef?: RefObject<HTMLElement | null>;
}

const STAGE_CLEAR_PROPS =
  "transform,opacity,clipPath,visibility,pointerEvents,willChange,position,zIndex,backgroundColor,boxShadow";
const DIAGONAL_X = "35vw";

/** Solves a CSS cubic-bezier(x1, y1, x2, y2) curve for GSAP timelines. */
function createCubicBezierEase(x1: number, y1: number, x2: number, y2: number) {
  const sample = (t: number, a: number, b: number) =>
    ((1 - 3 * b + 3 * a) * t + (3 * b - 6 * a)) * t * t + 3 * a * t;
  const slope = (t: number, a: number, b: number) =>
    3 * (1 - 3 * b + 3 * a) * t * t + 2 * (3 * b - 6 * a) * t + 3 * a;

  return (progress: number): number => {
    if (progress <= 0) return 0;
    if (progress >= 1) return 1;
    let t = progress;
    for (let i = 0; i < 6; i++) {
      const dx = sample(t, x1, x2) - progress;
      const d = slope(t, x1, x2);
      if (Math.abs(d) < 1e-6) break;
      t = Math.min(1, Math.max(0, t - dx / d));
    }
    return sample(t, y1, y2);
  };
}

// Asymmetric studio curves: responsive pickup with a long, unhurried settle.
const ABOUT_OPEN_EASE = createCubicBezierEase(0.72, 0, 0.16, 1);
const ABOUT_CLOSE_EASE = createCubicBezierEase(0.7, 0, 0.2, 1);

export function AboutSidebar({
  isOpen,
  onClose,
  navbarRef,
  mainRef,
}: AboutSidebarProps) {
  const backdropRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const mediaRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const bioRef = useRef<HTMLQuoteElement>(null);
  const actionsRef = useRef<HTMLDivElement>(null);
  const footerRef = useRef<HTMLElement>(null);

  const openTlRef = useRef<gsap.core.Timeline | null>(null);
  const closeTlRef = useRef<gsap.core.Timeline | null>(null);
  const isClosingRef = useRef(false);
  const prevOverflowRef = useRef<string>("");
  const restoreFocusRef = useRef<HTMLElement | null>(null);

  const { lang, toggleLang, t } = useLang();
  const { openResume } = useAppShell();
  const navigateToSection = useSectionNavigation();

  const getStageElements = useCallback(() => {
    const mainEl = mainRef?.current ?? document.getElementById("main");
    const navbarEl =
      navbarRef?.current ??
      (document.querySelector(".navbar") as HTMLElement | null);
    const targets = [mainEl, navbarEl].filter(
      (el): el is HTMLElement => el !== null,
    );
    return { mainEl, navbarEl, targets };
  }, [mainRef, navbarRef]);

  const cleanupStage = useCallback(() => {
    const { targets } = getStageElements();
    if (targets.length > 0) {
      gsap.killTweensOf(targets);
      gsap.set(targets, { clearProps: STAGE_CLEAR_PROPS });
      targets.forEach((el) => el.removeAttribute("aria-hidden"));
    }
    document.body.style.overflow = prevOverflowRef.current;
  }, [getStageElements]);

  const handleClose = useCallback(
    (afterClose?: () => void) => {
      if (isClosingRef.current) return;
      isClosingRef.current = true;

      openTlRef.current?.kill();
      openTlRef.current = null;

      const { targets } = getStageElements();
      const panelEl = panelRef.current;
      const backdropEl = backdropRef.current;

      if (!panelEl || !backdropEl) {
        cleanupStage();
        isClosingRef.current = false;
        onClose();
        afterClose?.();
        return;
      }

      const prefersReducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      const duration = prefersReducedMotion ? 0.01 : 0.78;
      const ease = prefersReducedMotion ? "none" : ABOUT_CLOSE_EASE;

      if (targets.length > 0) {
        gsap.set(targets, { visibility: "visible" });
      }

      const tl = gsap.timeline({
        onComplete: () => {
          closeTlRef.current = null;
          cleanupStage();
          if (!afterClose) {
            restoreFocusRef.current?.focus?.();
          }
          isClosingRef.current = false;
          onClose();
          afterClose?.();
        },
      });
      closeTlRef.current = tl;

      // Exact reverse diagonal exit: menu glides back up-left above viewport
      // while main site returns up-left from (+35vw, +100vh) to (0, 0).
      const vh = window.innerHeight;
      tl.to(
        panelEl,
        {
          x: `-${DIAGONAL_X}`,
          y: -vh,
          duration,
          ease,
        },
        0,
      );

      if (!prefersReducedMotion) {
        const innerTargets = [
          headerRef.current,
          mediaRef.current,
          bioRef.current,
          actionsRef.current,
          footerRef.current,
        ].filter((el): el is HTMLElement => el !== null);

        if (innerTargets.length > 0) {
          tl.to(
            innerTargets,
            {
              x: -6,
              y: -10,
              opacity: 0.85,
              duration: 0.45,
              ease: "power2.in",
            },
            0,
          );
        }

        if (imgRef.current) {
          tl.to(
            imgRef.current,
            {
              scale: 1.03,
              duration: 0.55,
              ease: "power2.inOut",
            },
            0,
          );
        }
      }

      if (targets.length > 0) {
        tl.to(
          targets,
          {
            x: "0vw",
            y: 0,
            opacity: 1,
            duration,
            ease,
          },
          0,
        );
      }

      tl.to(
        backdropEl,
        {
          opacity: 0,
          duration: prefersReducedMotion ? 0.01 : 0.5,
          ease: "power2.inOut",
        },
        0.08,
      );
    },
    [cleanupStage, getStageElements, onClose],
  );

  // Close on Escape key
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) handleClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen, handleClose]);

  // GSAP Diagonal Full-Screen Entrance Choreography
  useLayoutEffect(() => {
    if (!isOpen || !panelRef.current || !backdropRef.current) return;

    isClosingRef.current = false;
    if (
      document.activeElement instanceof HTMLElement &&
      !panelRef.current.contains(document.activeElement)
    ) {
      restoreFocusRef.current = document.activeElement;
    }

    const scrollY = window.scrollY;
    const vh = window.innerHeight;
    prevOverflowRef.current = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const { mainEl, targets } = getStageElements();
    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const duration = prefersReducedMotion ? 0.01 : 0.92;
    const ease = prefersReducedMotion ? "none" : ABOUT_OPEN_EASE;

    const ctx = gsap.context(() => {
      // Prepare outgoing stage elements (Navbar + main content)
      if (mainEl) {
        const hasFlowHeight = mainEl.offsetHeight > 0;
        gsap.set(mainEl, {
          position: "relative",
          zIndex: 2,
          pointerEvents: "none",
          willChange: "transform, opacity",
          ...(hasFlowHeight
            ? {
                backgroundColor: "var(--color-bg)",
                boxShadow: "0 24px 80px rgba(0, 0, 0, 0.08)",
              }
            : {}),
          ...(scrollY > 0
            ? {
                clipPath: `polygon(0px ${scrollY}px, 100% ${scrollY}px, 100% ${scrollY + vh}px, 0px ${scrollY + vh}px)`,
              }
            : {}),
        });
      }

      targets.forEach((el) => el.setAttribute("aria-hidden", "true"));
      if (targets.length > 0) {
        gsap.set(targets, {
          x: "0vw",
          y: 0,
          opacity: 1,
          pointerEvents: "none",
          willChange: "transform, opacity",
        });
      }

      // Prepare incoming full-screen menu spatially above main page, offset
      // slightly left so it glides diagonally downward from the top.
      gsap.set(backdropRef.current, { opacity: 0 });
      gsap.set(panelRef.current, { x: `-${DIAGONAL_X}`, y: -vh });

      if (!prefersReducedMotion) {
        // Subtle diagonal lag inside the menu aligned with its descent vector.
        gsap.set(footerRef.current, { x: -6, y: -10, opacity: 0.85 });
        gsap.set(mediaRef.current, { x: -10, y: -18, scale: 0.985 });
        gsap.set(imgRef.current, {
          scale: 1.07,
          x: 0,
          y: 0,
          willChange: "transform",
        });
        gsap.set([bioRef.current, actionsRef.current], {
          x: -10,
          y: -16,
          opacity: 0.78,
        });
        gsap.set(headerRef.current, { x: -8, y: -12, opacity: 0.8 });
      }

      const tl = gsap.timeline({
        onComplete: () => {
          openTlRef.current = null;
          if (targets.length > 0 && !isClosingRef.current) {
            gsap.set(targets, { visibility: "hidden" });
          }
          panelRef.current?.focus({ preventScroll: true });
        },
      });
      openTlRef.current = tl;

      // 1. Subtle backdrop depth behind sliding planes
      tl.to(
        backdropRef.current,
        {
          opacity: 1,
          duration: prefersReducedMotion ? 0.01 : 0.65,
          ease: "power2.out",
        },
        0,
      );

      // 2. Main website is pushed diagonally downward toward bottom-right
      if (targets.length > 0) {
        tl.to(
          targets,
          {
            x: DIAGONAL_X,
            y: vh,
            opacity: prefersReducedMotion ? 1 : 0.92,
            duration,
            ease,
          },
          0,
        );
      }

      // 3. Full-screen About menu slides down from above along the exact same
      //    diagonal vector in continuous, linked motion.
      tl.to(
        panelRef.current,
        {
          x: "0vw",
          y: 0,
          duration,
          ease,
        },
        0,
      );

      if (!prefersReducedMotion) {
        // 4. Inertial follow-through inside the descending plane: bottom elements
        //    settle first as they enter, portrait optical zoom finishes last.
        tl.to(
          footerRef.current,
          {
            x: 0,
            y: 0,
            opacity: 1,
            duration: 0.72,
            ease: "power3.out",
          },
          0.12,
        )
          .to(
            mediaRef.current,
            {
              x: 0,
              y: 0,
              scale: 1,
              duration: 0.9,
              ease: "power3.out",
            },
            0.14,
          )
          .to(
            imgRef.current,
            {
              scale: 1,
              duration: 1.15,
              ease: "power2.out",
            },
            0.14,
          )
          .to(
            [bioRef.current, actionsRef.current, headerRef.current],
            {
              x: 0,
              y: 0,
              opacity: 1,
              duration: 0.82,
              stagger: 0.04,
              ease: "power3.out",
            },
            0.16,
          );
      }
    }, panelRef);

    // Bento Magnetic Negative Parallax on portrait hover
    const mediaEl = mediaRef.current;
    const imgEl = imgRef.current;
    let cleanupMouse: (() => void) | undefined;

    if (mediaEl && imgEl && !prefersReducedMotion) {
      const maxOffsetX = 8;
      const maxOffsetY = 6;
      const hoverScale = 1.02;

      const handleMouseMove = (e: MouseEvent) => {
        const rect = mediaEl.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;

        const nx = (x - rect.width / 2) / (rect.width / 2);
        const ny = (y - rect.height / 2) / (rect.height / 2);

        gsap.to(imgEl, {
          x: -nx * maxOffsetX,
          y: -ny * maxOffsetY,
          scale: hoverScale,
          duration: 0.5,
          ease: "power2.out",
          overwrite: "auto",
        });
      };

      const handleMouseLeave = () => {
        gsap.to(imgEl, {
          x: 0,
          y: 0,
          scale: 1,
          duration: 0.9,
          ease: "power2.out",
          overwrite: "auto",
        });
      };

      mediaEl.addEventListener("mousemove", handleMouseMove);
      mediaEl.addEventListener("mouseleave", handleMouseLeave);

      cleanupMouse = () => {
        mediaEl.removeEventListener("mousemove", handleMouseMove);
        mediaEl.removeEventListener("mouseleave", handleMouseLeave);
      };
    }

    return () => {
      if (cleanupMouse) cleanupMouse();
      openTlRef.current?.kill();
      openTlRef.current = null;
      closeTlRef.current?.kill();
      closeTlRef.current = null;
      ctx.revert();
      cleanupStage();
    };
  }, [isOpen, getStageElements, cleanupStage]);

  if (!isOpen) return null;

  return (
    <>
      {/* Depth backdrop visible in the diagonal corner gap during transition */}
      <div
        ref={backdropRef}
        className="about-sidebar__backdrop"
        aria-hidden="true"
      />

      {/* Full-screen diagonal menu */}
      <aside
        ref={panelRef}
        className="about-sidebar"
        role="dialog"
        aria-modal="true"
        aria-label={t("about_aria")}
        tabIndex={-1}
      >
        {/* Top editorial bar */}
        <header ref={headerRef} className="about-sidebar__header">
          <button
            type="button"
            className="about-sidebar__brand"
            onClick={() => handleClose()}
            aria-label={t("about_close")}
          >
            <JosMarsalaLogo />
          </button>

          <div className="about-sidebar__header-controls">
            <button
              type="button"
              className="about-sidebar__lang-toggle"
              onClick={toggleLang}
              aria-label={t("lang_toggle_label")}
              title={t("lang_toggle_label")}
            >
              <span
                className={`about-sidebar__lang-opt ${lang === "en" ? "about-sidebar__lang-opt--active" : ""}`}
              >
                EN
              </span>
              <span className="about-sidebar__lang-divider">|</span>
              <span
                className={`about-sidebar__lang-opt ${lang === "es" ? "about-sidebar__lang-opt--active" : ""}`}
              >
                ES
              </span>
            </button>

            <button
              type="button"
              className="about-sidebar__close"
              onClick={() => handleClose()}
              aria-label={t("about_close")}
            >
              <span className="about-sidebar__bracket">[</span>
              <span className="about-sidebar__close-label">
                <DecryptedText
                  {...DECRYPTED_NAV}
                  text={t("about_close")}
                  className="about-sidebar__revealed"
                  encryptedClassName="about-sidebar__encrypted"
                />
              </span>
              <span className="about-sidebar__bracket">]</span>
            </button>
          </div>
        </header>

        {/* Center 2-column editorial layout */}
        <div className="about-sidebar__main">
          {/* Portrait frame */}
          <div ref={mediaRef} className="about-sidebar__media">
            <img
              ref={imgRef}
              src={portraitImg}
              alt="Jos Marsala"
              className="about-sidebar__img"
              draggable={false}
            />
          </div>

          {/* Bio & Actions column */}
          <div className="about-sidebar__body">
            <blockquote ref={bioRef} className="about-sidebar__bio" key={lang}>
              <p className="about-sidebar__bio-para">
                {t("about_bio_intro")}
                <DecryptedText
                  text={t("about_bio_kw_engineering")}
                  parentClassName="about-keyword"
                  encryptedClassName="about-keyword-enc"
                  animateOn="inViewHover"
                  speed={45}
                  maxIterations={12}
                  sequential={true}
                />
                {", "}
                <DecryptedText
                  text={t("about_bio_kw_design")}
                  parentClassName="about-keyword"
                  encryptedClassName="about-keyword-enc"
                  animateOn="inViewHover"
                  speed={45}
                  maxIterations={12}
                  sequential={true}
                />
                {t("about_bio_between")}
                <DecryptedText
                  text={t("about_bio_kw_business")}
                  parentClassName="about-keyword"
                  encryptedClassName="about-keyword-enc"
                  animateOn="inViewHover"
                  speed={45}
                  maxIterations={12}
                  sequential={true}
                />
                {t("about_bio_outro")}
              </p>
              <p className="about-sidebar__bio-para">{t("about_bio_second")}</p>
            </blockquote>

            <div ref={actionsRef} className="about-sidebar__actions">
              <a
                href="mailto:jossmarsala@gmail.com"
                className="about-sidebar__cta"
                aria-label={t("about_cta")}
              >
                <span className="about-sidebar__bracket">[</span>
                <span className="about-sidebar__cta-label">
                  <DecryptedText
                    {...DECRYPTED_NAV}
                    text={t("about_cta")}
                    className="about-sidebar__revealed"
                    encryptedClassName="about-sidebar__encrypted"
                  />
                </span>
                <span className="about-sidebar__cta-arrow">↗</span>
                <span className="about-sidebar__bracket">]</span>
              </a>

              <div className="about-sidebar__socials">
                <a
                  href="https://github.com/jossmarsala"
                  className="about-sidebar__social-link"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="GitHub"
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path d="M12 0C5.37 0 0 5.37 0 12c0 5.3 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61-.546-1.385-1.335-1.755-1.335-1.755-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 21.795 24 17.295 24 12c0-6.63-5.37-12-12-12z" />
                  </svg>
                </a>
                <a
                  href="https://www.linkedin.com/in/josmarsala/"
                  className="about-sidebar__social-link"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="LinkedIn"
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 01-2.063-2.065 2.064 2.064 0 112.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
                  </svg>
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom quick-navigation & meta bar */}
        <footer ref={footerRef} className="about-sidebar__footer">
          <nav className="about-sidebar__nav" aria-label={t("about_aria")}>
            <a
              href="#work"
              className="about-sidebar__nav-link"
              onClick={(e) => {
                e.preventDefault();
                handleClose(() => navigateToSection("#work"));
              }}
            >
              <DecryptedText
                {...DECRYPTED_NAV}
                text={t("nav_work")}
                className="about-sidebar__revealed"
                encryptedClassName="about-sidebar__encrypted"
              />
            </a>
            <button
              type="button"
              className="about-sidebar__nav-link"
              onClick={() => handleClose(() => openResume())}
            >
              <DecryptedText
                {...DECRYPTED_NAV}
                text={t("nav_resume")}
                className="about-sidebar__revealed"
                encryptedClassName="about-sidebar__encrypted"
              />
            </button>
          </nav>

          <span className="about-sidebar__meta">
            © {new Date().getFullYear()}
          </span>
        </footer>
      </aside>
    </>
  );
}

export default AboutSidebar;
