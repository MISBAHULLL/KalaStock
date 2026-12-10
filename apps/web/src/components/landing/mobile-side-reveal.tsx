"use client";

import { useEffect, useRef, type ReactNode } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

interface HeroFloatCardsProps {
  readonly children: ReactNode;
}

export function HeroFloatCards({ children }: HeroFloatCardsProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;

    const mm = gsap.matchMedia();

    // Mobile-only: slide dark-ink metric cards alternating from left & right screen edges
    mm.add("(max-width: 959px) and (prefers-reduced-motion: no-preference)", () => {
      const cards = root.querySelectorAll<HTMLElement>(".ks-lp-dark-card");

      cards.forEach((card, idx) => {
        const fromLeft = idx % 2 === 0;
        gsap.fromTo(
          card,
          {
            opacity: 0,
            x: fromLeft ? -48 : 48,
            rotation: fromLeft ? -1.4 : 1.4,
          },
          {
            opacity: 1,
            x: 0,
            rotation: 0,
            duration: 0.65,
            ease: "power3.out",
            scrollTrigger: {
              trigger: card,
              start: "top 90%",
              once: true,
            },
          },
        );
      });
    });

    return () => {
      mm.revert();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="ks-lp-float-cards"
      aria-label="Pratinjau metrik operasional KalaStock"
    >
      {children}
    </div>
  );
}
