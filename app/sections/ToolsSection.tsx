"use client";

import Image from "next/image";
import { memo, useEffect, useRef, useState, type ReactNode } from "react";
import * as m from "motion/react-m";
import {
  LazyMotion,
  animate,
  delay as schedule,
  domAnimation,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from "motion/react";
import { Container } from "@/app/components/system/Container";
import { SectionIntro } from "@/app/components/system/SectionIntro";
import type { Dictionary } from "@/app/i18n/getDictionary";
import { SpaceBackdrop } from "@/app/components/system/SpaceBackdrop";
import { getToolStatIcon } from "./toolStatIcons";
import { useCardTilt } from "./useCardTilt";
import styles from "./ToolsSection.module.css";

type ToolCopy = Dictionary["tools"];
type Rarity = "Rare" | "Epic" | "Legendary";

const RARITY_ORDER: Rarity[] = ["Legendary", "Epic", "Rare"];
const RARITY_LEVELS: Record<Rarity, number> = {
  Rare: 1,
  Epic: 2,
  Legendary: 3,
};

/** Seconds between neighbouring cards being dealt, and between a card's sockets powering on. */
const DEAL_STAGGER = 0.09;
const SOCKET_STAGGER = 0.09;
/** How long after its deal starts a card has turned far enough to show its sockets. */
const SOCKETS_START = 0.7;

const DEAL_TRANSITION = {
  type: "spring" as const,
  stiffness: 90,
  damping: 16,
  mass: 0.9,
};

// Release the temporary layers well before the face becomes visible at 90°.
const LAYER_RELEASE_ANGLE = 140;
const STAT_PREP_MS = 100;
const WAITING_STAT = { opacity: 0.001, transform: "scale(0.8)" };

function revealStats(entry: IntersectionObserverEntry | null, dealDelay: number, instant: boolean) {
  if (!entry) return;
  const slot = entry.target;
  const stats = slot.querySelectorAll<HTMLElement>(`.${styles.traits} > div`);

  // The server renders the same waiting pose for both motion preferences.
  if (instant) {
    for (const stat of stats) {
      stat.style.removeProperty("opacity");
      stat.style.removeProperty("transform");
    }
    return;
  }

  // Set up each card's stats just before they appear, off the flip's first
  // frame. Subtract any frame overshoot to stay on the original deal clock.
  schedule((overshoot) => {
    if (!slot.isConnected) return;
    stats.forEach((stat, index) => {
      const transition = {
        ...DEAL_TRANSITION,
        stiffness: 260,
        delay: (STAT_PREP_MS - overshoot) / 1000 + index * SOCKET_STAGGER,
      };
      // Separate effects preserve Motion's distinct opacity and scale curves.
      animate(stat, { opacity: [WAITING_STAT.opacity, 1] }, transition);
      animate(stat, { scale: [0.8, 1] }, transition);
    });
  }, (dealDelay + SOCKETS_START) * 1000 - STAT_PREP_MS);
}

/**
 * Flips a card face-up as it's dealt. Which side shows follows the rotation itself:
 * Safari flattens this flip, so backface-visibility and depth can't be relied on.
 */
function DealtCard({
  column,
  delay,
  instant,
  children,
}: {
  column: number;
  delay: number;
  instant: boolean;
  children: ReactNode;
}) {
  const flipper = useRef<HTMLDivElement>(null);
  const rotateY = useMotionValue(180);
  const backVisibility = useTransform(rotateY, (angle) => (angle > 90 ? "visible" : "hidden"));

  useEffect(() => {
    const element = flipper.current;
    const slot = element?.parentElement;
    if (instant || !element || !slot || rotateY.get() <= LAYER_RELEASE_ANGLE) return;

    // Observe the stationary slot so the flip itself cannot trigger an exit.
    const observer = new IntersectionObserver(([entry]) => {
      element.toggleAttribute(
        "data-preparing",
        !!entry?.isIntersecting && rotateY.get() > LAYER_RELEASE_ANGLE,
      );
    }, { rootMargin: "500px 0px" });
    observer.observe(slot);

    const release = () => {
      observer.disconnect();
      element.removeAttribute("data-preparing");
      unsubscribe();
    };
    const unsubscribe = rotateY.on("change", (angle) => {
      if (angle <= LAYER_RELEASE_ANGLE) release();
    });
    return release;
  }, [instant, rotateY]);

  return (
    // Opacity would flatten the flip, so it stays on the slot around this.
    <m.div
      ref={flipper}
      className={styles.flipper}
      style={{ rotateY }}
      variants={{
        waiting: { rotateY: 180, rotateZ: (column - 1.5) * 3, y: -64, scale: 0.94 },
        dealt: {
          rotateY: 0,
          rotateZ: 0,
          y: 0,
          scale: 1,
          transition: instant ? { duration: 0 } : { ...DEAL_TRANSITION, delay },
        },
      }}
    >
      {children}
      <m.div className={styles.cardBack} style={{ visibility: backVisibility }} aria-hidden="true">
        <span>JH</span>
      </m.div>
    </m.div>
  );
}

export function ToolsSection({ copy }: { copy: ToolCopy }) {
  const items = copy.items;
  const [hoveredRarity, setHoveredRarity] = useState<Rarity | null>(null);
  const [pinnedRarity, setPinnedRarity] = useState<Rarity | null>(null);
  const spotlitRarity = hoveredRarity ?? pinnedRarity;

  const { trackPointer, releasePointer } = useCardTilt();

  return (
    <section
      id="tools"
      className={`editorial-section ${styles.section}`}
      aria-labelledby="tools-heading"
    >
      <SpaceBackdrop variant="tools" />
      <Container>
        <SectionIntro
          label={copy.label}
          title={copy.title}
          description={copy.description}
          id="tools-heading"
          align="split"
        />

        <div className={`${styles.register} motion-section-content`}>
          <div
            className={styles.rarities}
            role="list"
            aria-label={copy.rarityGuideLabel}
            // Cleared here, not per tile, so crossing the gap between tiles keeps the spotlight.
            onPointerLeave={() => setHoveredRarity(null)}
          >
            {RARITY_ORDER.map((rarity) => {
              const count = items.filter((item) => item.rarity === rarity).length;

              return (
                <div key={rarity} className={styles.raritySlot} role="listitem">
                  <button
                    type="button"
                    className={styles.rarityButton}
                    data-rarity={rarity.toLowerCase()}
                    aria-pressed={pinnedRarity === rarity}
                    onClick={() => setPinnedRarity((pinned) => (pinned === rarity ? null : rarity))}
                    onPointerEnter={(event) => {
                      trackPointer(event);
                      if (event.pointerType === "mouse") setHoveredRarity(rarity);
                    }}
                    onPointerMove={trackPointer}
                    onPointerLeave={releasePointer}
                  >
                    <span className={styles.rarityTile} data-tilt>
                      <span className={styles.foil} aria-hidden="true" />
                      {/* One miniature for each card of this rarity. */}
                      <span className={styles.stack} aria-hidden="true">
                        {Array.from({ length: count }, (_, cardIndex) => (
                          <span
                            key={cardIndex}
                            className={styles.miniCard}
                            style={
                              {
                                "--card-index": cardIndex,
                                "--card-offset": cardIndex - (count - 1) / 2,
                              } as React.CSSProperties
                            }
                          >
                            {cardIndex === count - 1 &&
                              Array.from(
                                { length: RARITY_LEVELS[rarity] },
                                (_, pipIndex) => <i key={pipIndex} />,
                              )}
                          </span>
                        ))}
                      </span>
                      <span className={styles.rarityText}>
                        <strong>{copy.rarities[rarity]}</strong>
                        <small>{copy.rarityNotes[rarity]}</small>
                      </span>
                      <b>{String(count).padStart(2, "0")}</b>
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        <div
          className={`${styles.grid} motion-section-content`}
          role="list"
          aria-label={copy.collectionLabel}
          data-spotlight={spotlitRarity?.toLowerCase()}
        >
          <ToolCards copy={copy} />
        </div>
      </Container>
    </section>
  );
}

// Spotlight changes only affect the grid's data attribute. Keep the deck and
// its motion variants stable while the pointer crosses the rarity buttons.
const ToolCards = memo(function ToolCards({ copy }: { copy: ToolCopy }) {
  const prefersReducedMotion = useReducedMotion();
  const { trackPointer, releasePointer } = useCardTilt();
  const items = copy.items;
  const total = String(items.length).padStart(2, "0");

  return (
    <LazyMotion features={domAnimation}>
      {items.map((item, index) => {
        const rarity = item.rarity as Rarity;
        const cardNumber = String(index + 1).padStart(2, "0");
        const column = index % 4;
        const dealDelay = prefersReducedMotion ? 0 : column * DEAL_STAGGER;

        return (
          <m.div
            key={item.name}
            onViewportEnter={(entry) => revealStats(entry, dealDelay, prefersReducedMotion === true)}
            className={styles.slot}
            role="listitem"
            initial="waiting"
            whileInView="dealt"
            viewport={{ once: true, amount: 0.12 }}
            onPointerEnter={trackPointer}
            onPointerMove={trackPointer}
            onPointerLeave={releasePointer}
            variants={{
              waiting: { opacity: 0 },
              dealt: {
                opacity: 1,
                transition: { duration: prefersReducedMotion ? 0 : 0.18, delay: dealDelay },
              },
            }}
          >
            <DealtCard column={column} delay={dealDelay} instant={prefersReducedMotion === true}>
              <article
                className={styles.card}
                data-rarity={rarity.toLowerCase()}
                data-tool={item.name}
                data-tilt
              >
                <div className={styles.foil} aria-hidden="true" />
                <div className={styles.dim} aria-hidden="true" />
                <div className={styles.frame}>
                  <header className={styles.header}>
                    <span className={styles.number}>
                      № {cardNumber}<i>/</i>{total}
                    </span>
                    <span className={styles.rarity}>
                      <span aria-hidden="true">
                        {Array.from(
                          { length: RARITY_LEVELS[rarity] },
                          (_, pipIndex) => <i key={pipIndex} />,
                        )}
                      </span>
                      {copy.rarities[rarity]}
                    </span>
                  </header>

                  <div className={styles.art} aria-hidden="true">
                    {item.imageName ? (
                      <span className={styles.logo}>
                        <Image
                          src={`/img/tools/${item.imageName}.png`}
                          alt=""
                          width={112}
                          height={112}
                          sizes="112px"
                        />
                      </span>
                    ) : (
                      <span className={styles.monogram}>
                        {item.name.slice(0, 2).toUpperCase()}
                      </span>
                    )}
                  </div>

                  <div className={styles.identity}>
                    <p>{item.title}</p>
                    <h3>{item.name}</h3>
                  </div>

                  <p className={styles.flavor}>{item.flavor}</p>

                  <dl className={styles.traits} aria-label={copy.traitsLabel}>
                    {item.stats.map((stat, statIndex) => {
                      const icon = getToolStatIcon(item.name, statIndex);

                      return (
                        <div key={stat.label} style={WAITING_STAT}>
                          <dt>
                            {icon && (
                              <span
                                className={styles.socket}
                                data-animation={icon.animation}
                                style={
                                  {
                                    "--stat-color": icon.color,
                                    "--stat-index": statIndex,
                                  } as React.CSSProperties
                                }
                                aria-hidden="true"
                              >
                                <icon.Icon />
                              </span>
                            )}
                            {stat.label}
                          </dt>
                          <dd>{stat.value}</dd>
                        </div>
                      );
                    })}
                  </dl>

                  <footer className={styles.footer}>
                    <span>{item.category}</span>
                  </footer>
                </div>
              </article>
            </DealtCard>
          </m.div>
        );
      })}
    </LazyMotion>
  );
});
