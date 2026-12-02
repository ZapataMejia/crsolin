import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ChevronLeftIcon, ChevronRightIcon } from "@heroicons/react/24/outline";
import ThemeProvider from "../theme-provider";
import { CLIENTES } from "../../data/site";

const ITEMS = CLIENTES.items;
const N = ITEMS.length;
const FADE = 20;
const COPIES = [0, 1, 2] as const;

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function slideLeft(track: HTMLElement, slide: HTMLElement) {
  const trackRect = track.getBoundingClientRect();
  const slideRect = slide.getBoundingClientRect();
  return slideRect.left - trackRect.left + track.scrollLeft;
}

function nearestIndex(track: HTMLElement) {
  const slides = Array.from(track.children) as HTMLElement[];
  if (!slides.length) return 0;
  let best = 0;
  let bestDist = Infinity;
  slides.forEach((el, i) => {
    const dist = Math.abs(slideLeft(track, el) - track.scrollLeft);
    if (dist < bestDist) {
      bestDist = dist;
      best = i;
    }
  });
  return best;
}

function realIndex(i: number) {
  return ((i % N) + N) % N;
}

function stepOf(track: HTMLElement) {
  const slides = Array.from(track.children) as HTMLElement[];
  if (slides.length < 2) return slides[0]?.getBoundingClientRect().width ?? 0;
  return slideLeft(track, slides[1]) - slideLeft(track, slides[0]);
}

function ArrowButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="grid h-12 w-12 shrink-0 cursor-pointer place-items-center rounded-full bg-[#0a325c] text-white shadow-sm transition duration-200 hover:bg-[#1a56a0] hover:shadow-md active:scale-[0.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-[#0a325c]"
      style={{ touchAction: "manipulation" }}
    >
      {children}
    </button>
  );
}

export function ClientesSection() {
  const trackRef = useRef<HTMLDivElement>(null);
  const pendingRef = useRef<number | null>(null);
  const jumpingRef = useRef(false);
  const settleTimer = useRef<number>(0);
  const rafRef = useRef(0);
  const settledRef = useRef(0);
  const [current, setCurrent] = useState(0);
  const [status, setStatus] = useState("");
  const [fade, setFade] = useState({ start: 0, end: FADE });

  const updateFade = useCallback((track: HTMLElement) => {
    const max = Math.max(0, track.scrollWidth - track.clientWidth);
    setFade({
      start: track.scrollLeft > FADE ? FADE : 0,
      end: max - track.scrollLeft > FADE ? FADE : 0,
    });
  }, []);

  const announce = useCallback((index: number) => {
    const item = ITEMS[realIndex(index)];
    setStatus(`Cliente ${realIndex(index) + 1} de ${N}: ${item.name}`);
  }, []);

  const park = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;
    const step = stepOf(track);
    const idx = nearestIndex(track);
    let delta = 0;
    if (idx >= 2 * N) delta = -step * N;
    else if (idx < N) delta = step * N;
    if (!delta) return;
    jumpingRef.current = true;
    track.scrollTo({ left: track.scrollLeft + delta, behavior: "auto" });
    requestAnimationFrame(() => {
      jumpingRef.current = false;
    });
  }, []);

  const scrollToIndex = useCallback(
    (index: number, say: boolean) => {
      const track = trackRef.current;
      if (!track) return;
      const slides = Array.from(track.children) as HTMLElement[];
      if (index < 0 || index >= slides.length) return;
      pendingRef.current = index;
      setCurrent(realIndex(index));
      track.scrollTo({
        left: slideLeft(track, slides[index]),
        behavior: prefersReducedMotion() ? "auto" : "smooth",
      });
      if (say) announce(index);
    },
    [announce]
  );

  const settle = useCallback(() => {
    const track = trackRef.current;
    if (!track || jumpingRef.current) return;
    const at = nearestIndex(track);
    if (pendingRef.current !== null && at !== pendingRef.current) return;
    pendingRef.current = null;
    park();
    const idx = realIndex(nearestIndex(track));
    setCurrent(idx);
    updateFade(track);
    if (idx !== settledRef.current) {
      settledRef.current = idx;
      announce(idx);
    }
  }, [announce, park, updateFade]);

  useLayoutEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const align = () => {
      const copy = stepOf(track) * N;
      jumpingRef.current = true;
      track.scrollTo({ left: copy, behavior: "auto" });
      requestAnimationFrame(() => {
        jumpingRef.current = false;
      });
    };
    align();
    const id = requestAnimationFrame(align);
    const t = window.setTimeout(align, 80);
    return () => {
      cancelAnimationFrame(id);
      window.clearTimeout(t);
    };
  }, []);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    updateFade(track);

    const onScroll = () => {
      if (jumpingRef.current) return;
      if (rafRef.current) return;
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = 0;
        if (jumpingRef.current) return;
        updateFade(track);
        if (pendingRef.current === null) {
          setCurrent(realIndex(nearestIndex(track)));
        }
      });
      if (!("onscrollend" in track)) {
        window.clearTimeout(settleTimer.current);
        settleTimer.current = window.setTimeout(settle, 140);
      }
    };

    const onScrollEnd = () => settle();
    const onResize = () => updateFade(track);

    track.addEventListener("scroll", onScroll, { passive: true });
    track.addEventListener("scrollend", onScrollEnd);
    window.addEventListener("resize", onResize);
    return () => {
      track.removeEventListener("scroll", onScroll);
      track.removeEventListener("scrollend", onScrollEnd);
      window.removeEventListener("resize", onResize);
      window.clearTimeout(settleTimer.current);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [settle, updateFade]);

  const go = (dir: -1 | 1) => {
    const track = trackRef.current;
    if (!track || jumpingRef.current) return;
    const slides = Array.from(track.children) as HTMLElement[];
    const from =
      pendingRef.current !== null ? pendingRef.current : nearestIndex(track);
    const next = from + dir;
    if (next < 0 || next >= slides.length) return;
    pendingRef.current = next;
    setCurrent(realIndex(next));
    track.scrollTo({
      left: slideLeft(track, slides[next]),
      behavior: prefersReducedMotion() ? "auto" : "smooth",
    });
    announce(next);
  };

  const mask = `linear-gradient(to right, transparent, #000 ${fade.start}px, #000 calc(100% - ${fade.end}px), transparent)`;

  return (
    <ThemeProvider>
      <section
        id="clientes"
        className="scroll-mt-28 border-t border-[var(--border)] bg-[var(--mist)] px-6 py-16 lg:py-20"
      >
        <div className="container mx-auto">
          <div className="mx-auto max-w-2xl text-center">
            <p className="mb-3 text-sm font-semibold uppercase tracking-widest text-[var(--blue)]">
              {CLIENTES.kicker}
            </p>
            <h2 className="scroll-mt-28 text-balance text-3xl font-bold leading-tight text-[var(--navy)] md:text-4xl">
              {CLIENTES.title}
            </h2>
            <p className="mt-3 text-base leading-relaxed text-[var(--muted)] md:text-lg">
              {CLIENTES.subtitle}
            </p>
          </div>

          <div
            className="mt-12"
            aria-roledescription="carousel"
            aria-label="Logos de clientes"
          >
            <div className="flex items-center gap-3 sm:gap-4">
              <ArrowButton label="Clientes anteriores" onClick={() => go(-1)}>
                <ChevronLeftIcon className="h-5 w-5" aria-hidden="true" />
              </ArrowButton>

              <div
                id="clientes-track"
                ref={trackRef}
                role="group"
                aria-label="Logos"
                tabIndex={0}
                className="flex min-w-0 flex-1 gap-5 overflow-x-auto overscroll-x-contain py-1 [-ms-overflow-style:none] [scrollbar-width:none] [--cell:calc(100%-1.25rem)] sm:[--cell:19rem] lg:[--cell:24rem] [&::-webkit-scrollbar]:hidden"
                style={{
                  touchAction: "manipulation",
                  WebkitMaskImage: mask,
                  maskImage: mask,
                }}
              >
                {COPIES.flatMap((copy) =>
                  ITEMS.map((item, i) => (
                    <figure
                      key={`${copy}-${item.name}`}
                      role={copy === 1 ? "group" : undefined}
                      aria-roledescription={copy === 1 ? "slide" : undefined}
                      aria-label={
                        copy === 1 ? `${i + 1} de ${N}: ${item.name}` : undefined
                      }
                      aria-hidden={copy === 1 ? undefined : true}
                      className="flex w-[var(--cell)] shrink-0 snap-start flex-col items-center"
                    >
                      <div
                        className="grid h-44 w-full place-items-center rounded-2xl px-4 sm:h-52 sm:px-5"
                        style={{
                          colorScheme:
                            item.tone === "dark" ? "only dark" : "only light",
                          backgroundColor:
                            item.tone === "dark" ? "#1c1c1c" : "#ffffff",
                          boxShadow:
                            item.tone === "dark"
                              ? "inset 0 0 0 1px rgba(255,255,255,0.12)"
                              : "inset 0 0 0 1px rgba(10, 50, 92, 0.08)",
                        }}
                      >
                        {item.src ? (
                          <img
                            src={item.src}
                            alt={copy === 1 ? `Logo de ${item.name}` : ""}
                            width={item.width}
                            height={item.height}
                            loading="lazy"
                            decoding="async"
                            className="block h-auto max-h-28 w-auto max-w-[92%] object-contain sm:max-h-36"
                          />
                        ) : (
                          <p
                            className="text-center text-xl font-semibold leading-tight tracking-tight sm:text-2xl"
                            style={{ color: "#0a325c" }}
                          >
                            Grupo Etherea
                          </p>
                        )}
                      </div>
                      <figcaption className="mt-3 min-h-[2.5rem] w-full text-center text-sm font-medium leading-snug text-[var(--muted)]">
                        {item.name}
                      </figcaption>
                    </figure>
                  ))
                )}
              </div>

              <ArrowButton label="Clientes siguientes" onClick={() => go(1)}>
                <ChevronRightIcon className="h-5 w-5" aria-hidden="true" />
              </ArrowButton>
            </div>

            <p className="sr-only" role="status" aria-live="polite">
              {status}
            </p>

            <nav
              className="mt-6 flex justify-center gap-1.5"
              aria-label="Elegir cliente"
            >
              {ITEMS.map((item, i) => {
                const active = i === current;
                return (
                  <button
                    key={item.name}
                    type="button"
                    aria-label={`Ir a ${item.name}`}
                    aria-current={active ? "true" : undefined}
                    onClick={() => scrollToIndex(i + N, true)}
                    className="grid h-6 w-6 cursor-pointer place-items-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0a325c]"
                    style={{ touchAction: "manipulation" }}
                  >
                    <span
                      className={
                        active
                          ? "block h-1.5 w-4 rounded-full bg-[#0a325c]"
                          : "block h-1.5 w-1.5 rounded-full bg-[#0a325c]/30"
                      }
                    />
                  </button>
                );
              })}
            </nav>
          </div>
        </div>
      </section>
    </ThemeProvider>
  );
}

export default ClientesSection;
