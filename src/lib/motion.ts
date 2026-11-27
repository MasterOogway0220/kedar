// Shared page behaviour: compliance menu, chapter highlight, smooth scroll, reveals, and the home page's scroll and pointer effects.
import Lenis from "lenis";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";

gsap.registerPlugin(ScrollTrigger, SplitText);
const $ = <E extends Element = HTMLElement>(s: string): E | null =>
  document.querySelector<E>(s);
const $$ = <E extends Element = HTMLElement>(s: string): E[] => [
  ...document.querySelectorAll<E>(s),
];

/* ---------- compliance menu ---------- */
const dropBtn = $<HTMLButtonElement>(".drop > button");
const dropList = document.getElementById("docs-menu");
if (dropBtn && dropList) {
  const set = (open: boolean) => {
    dropBtn.setAttribute("aria-expanded", String(open));
    dropList.hidden = !open;
  };
  dropBtn.addEventListener("click", () => set(dropList.hidden === true));
  document.addEventListener("click", (e) => {
    if (!dropBtn.parentElement!.contains(e.target as Node)) set(false);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !dropList.hidden) {
      set(false);
      dropBtn.focus();
    }
  });
}

/* ---------- chapter highlight ---------- */
const links = $$<HTMLAnchorElement>(".chapters a");
if (links.length) {
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries)
        if (e.isIntersecting)
          links.forEach((a) => {
            const on = a.hash === "#" + e.target.id;
            a.classList.toggle("on", on);
            if (on) {
              a.setAttribute("aria-current", "true");
              const strip = a.closest("ul")!; // on phones the strip scrolls sideways: keep the current chapter in view
              strip.scrollTo({
                left: a.parentElement!.offsetLeft - 16,
                behavior: "smooth",
              });
            } else a.removeAttribute("aria-current");
          });
    },
    { rootMargin: "-45% 0px -50% 0px" },
  );
  links.forEach((a) => {
    const s = document.getElementById(a.hash.slice(1));
    if (s) io.observe(s);
  });
}

/* ---------- motion (off for reduced motion and the "Stop Animations" setting) ---------- */
const motion =
  !matchMedia("(prefers-reduced-motion: reduce)").matches &&
  !document.body.classList.contains("a11y-stop-animations");
const touch = matchMedia("(pointer: coarse)").matches;

let lenis: Lenis | undefined;
if (motion && !touch) {
  // Lenis binds blocking touch listeners, so phones keep the native scroller
  lenis = new Lenis({ lerp: 0.12, anchors: { offset: -112 } });
  lenis.on("scroll", ScrollTrigger.update);
  gsap.ticker.add((t) => lenis!.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
  // an open dialog (photo viewer) must not scroll the page behind it
  new MutationObserver(() =>
    document.querySelector("dialog[open]") ? lenis!.stop() : lenis!.start(),
  ).observe(document.body, { subtree: true, attributeFilter: ["open"] });
}

if (motion) {
  document.documentElement.classList.add("motion");

  /* reveals, every page */
  $$("[data-split]").forEach((n) =>
    SplitText.create(n, {
      type: "lines",
      aria: "none", // the text stays in the page, so no aria-label copy is needed
      mask: "lines",
      autoSplit: true,
      onSplit: (s) =>
        gsap.from(s.lines, {
          yPercent: 105,
          duration: 1,
          ease: "power4.out",
          stagger: 0.08,
          scrollTrigger: { trigger: n, start: "top 88%", once: true },
        }),
    }),
  );
  ScrollTrigger.batch("[data-rise]", {
    start: "top 92%",
    once: true,
    onEnter: (b) =>
      gsap.fromTo(
        b,
        { y: 32, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.8,
          ease: "power3.out",
          stagger: 0.07,
          clearProps: "transform",
        },
      ),
  });
  // inner page header: the big outlined number rises into place
  if ($(".phead__num")) gsap.from(".phead__num", { yPercent: 30, opacity: 0, duration: 1, ease: "power3.out", delay: 0.15 });

  /* home: hero chart draws itself, then reacts to the pointer */
  const chart = $<SVGSVGElement>(".hero__chart");
  const candles = $$<SVGGElement>(".hero__chart .candle");
  const trend = $(".hero__chart .trend") as SVGPathElement | null;
  if (chart && candles.length && trend) {
    const len = trend.getTotalLength();
    gsap
      .timeline({ delay: 0.2, onComplete: () => chart.classList.add("live") })
      .from(candles, {
        scaleY: 0,
        transformOrigin: "50% 100%",
        opacity: 0,
        duration: 0.5,
        ease: "power2.out",
        stagger: 0.035,
        clearProps: "transform,opacity",
      })
      .fromTo(
        trend,
        { strokeDasharray: len, strokeDashoffset: len },
        { strokeDashoffset: 0, duration: 1.4, ease: "power2.inOut" },
        "-=0.6",
      );
  }

  /* reading progress */
  const bar = $(".chapters__progress");
  if (bar)
    ScrollTrigger.create({
      start: 0,
      end: "max",
      onUpdate: (s) => bar.style.setProperty("--p", s.progress.toFixed(4)),
    });

  /* 01: numbers count up, the photo drifts in its frame */
  $$("[data-count]").forEach((dd) => {
    const [, num, rest] = dd.dataset.count!.match(/^(\d+)(.*)$/) ?? [];
    if (!num) return;
    const v = { n: 0 };
    gsap.to(v, {
      n: Number(num),
      duration: 1.6,
      ease: "power2.out",
      scrollTrigger: { trigger: dd, start: "top 90%", once: true },
      onUpdate: () => (dd.textContent = Math.round(v.n) + rest),
    });
  });
  const photo = $(".portrait__img img");
  if (photo)
    gsap.fromTo(
      photo,
      { scale: 1.18, yPercent: -7 },
      {
        yPercent: 7,
        ease: "none",
        scrollTrigger: {
          trigger: ".portrait",
          start: "top bottom",
          end: "bottom top",
          scrub: true,
        },
      },
    );

  /* 02: each strength fills from outline to solid as it crosses the screen */
  $$(".rows__t").forEach((t) =>
    gsap.to(t, {
      backgroundPositionX: "0%",
      ease: "none",
      scrollTrigger: {
        trigger: t,
        start: "top 88%",
        end: "top 48%",
        scrub: 0.4,
      },
    }),
  );

  /* 04: the statement lights up word by word */
  const statement = $("[data-words]");
  let words: Element[] = [];
  if (statement)
    words = SplitText.create(statement, {
      type: "words",
      aria: "none",
      wordsClass: "w",
    }).words;

  /* 06: article images wipe in */
  $$("#articles .post img").forEach((img) =>
    gsap.fromTo(
      img,
      { "--wipe": "100%" },
      {
        "--wipe": "0%",
        ease: "power2.out",
        duration: 1.1,
        scrollTrigger: { trigger: img, start: "top 92%", once: true },
      },
    ),
  );

  /* ticker speeds up with the scroll */
  const run = $(".ticker__run")?.getAnimations()[0];
  if (run) {
    const speed = { r: 1 };
    ScrollTrigger.create({
      onUpdate: (s) => {
        gsap.to(speed, {
          r: 1 + Math.min(Math.abs(s.getVelocity()) / 250, 6),
          duration: 0.2,
          overwrite: true,
          onUpdate: () => void (run.playbackRate = speed.r),
        });
        gsap.to(speed, {
          r: 1,
          duration: 1.2,
          delay: 0.25,
          ease: "power2.out",
          onUpdate: () => void (run.playbackRate = speed.r),
        });
      },
    });
  }

  const mm = gsap.matchMedia();

  /* desktop with a mouse: pinned scenes and pointer effects */
  mm.add("(pointer: fine) and (min-width: 900px)", () => {
    const off: (() => void)[] = [];
    const on = <K extends keyof HTMLElementEventMap>(
      el: HTMLElement,
      type: K,
      fn: (e: HTMLElementEventMap[K]) => void,
    ) => {
      el.addEventListener(type, fn);
      off.push(() => el.removeEventListener(type, fn));
    };
    const top = () => $(".bar")?.offsetHeight ?? 56;

    // hero: held in place while the chart zooms towards you and the words step back
    const hero = $(".hero");
    if (hero && chart) {
      gsap
        .timeline({
          scrollTrigger: {
            trigger: hero,
            start: () => `top ${top()}px`,
            end: "+=70%",
            pin: true,
            scrub: 0.6,
            invalidateOnRefresh: true,
          },
        })
        .to(".hero__copy", { yPercent: -14, opacity: 0.25, ease: "none" }, 0)
        .to(chart, { scale: 1.45, xPercent: -14, yPercent: 6, ease: "none" }, 0)
        .to(".hero__chart .trend", { strokeWidth: 5, ease: "none" }, 0);

      // pointer: the chart leans towards it and the candles under it lift
      const tiltX = gsap.quickTo(chart, "rotationY", {
        duration: 0.8,
        ease: "power3.out",
      });
      const tiltY = gsap.quickTo(chart, "rotationX", {
        duration: 0.8,
        ease: "power3.out",
      });
      const cursor = chart.querySelector<SVGLineElement>(".cursor")!;
      on(hero, "pointermove", (e) => {
        const r = hero.getBoundingClientRect();
        tiltX(((e.clientX - r.left) / r.width - 0.5) * 14);
        tiltY(-((e.clientY - r.top) / r.height - 0.5) * 10);
        const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(
          chart.getScreenCTM()!.inverse(),
        );
        cursor.setAttribute("x1", String(pt.x));
        cursor.setAttribute("x2", String(pt.x));
        candles.forEach((c) => {
          const x = Number(c.querySelector("rect")!.getAttribute("x")) + 7;
          c.classList.toggle("near", Math.abs(x - pt.x) < 34);
        });
      });
      on(hero, "pointerleave", () => {
        tiltX(0);
        tiltY(0);
        candles.forEach((c) => c.classList.remove("near"));
      });
    }

    // 03: the two service cards slide in from either side
    $$("#services .card").forEach((c, i) =>
      gsap.fromTo(
        c,
        { xPercent: i ? 12 : -12, rotate: i ? 2 : -2 },
        {
          xPercent: 0,
          rotate: 0,
          ease: "none",
          scrollTrigger: {
            trigger: "#services .cards",
            start: "top bottom",
            end: "top 45%",
            scrub: 0.5,
          },
        },
      ),
    );

    // 04: the philosophy statement is held while it lights up
    if (statement && words.length)
      gsap.to(words, {
        opacity: 1,
        stagger: 0.1,
        ease: "none",
        scrollTrigger: {
          trigger: "#philosophy",
          start: () => `top ${top() + 42}px`,
          end: "+=90%",
          pin: true,
          scrub: 0.4,
          invalidateOnRefresh: true,
        },
      });

    // 05: a soft light follows the pointer across each card
    $$("[data-spot]").forEach((card) =>
      on(card, "pointermove", (e) => {
        const r = card.getBoundingClientRect();
        card.style.setProperty("--mx", `${e.clientX - r.left}px`);
        card.style.setProperty("--my", `${e.clientY - r.top}px`);
      }),
    );

    // buttons lean towards the pointer
    $$("[data-magnetic] .btn").forEach((b) => {
      const x = gsap.quickTo(b, "x", { duration: 0.5, ease: "power3.out" }),
        y = gsap.quickTo(b, "y", { duration: 0.5, ease: "power3.out" });
      on(b, "pointermove", (e) => {
        const r = b.getBoundingClientRect();
        x((e.clientX - r.left - r.width / 2) * 0.3);
        y((e.clientY - r.top - r.height / 2) * 0.4);
      });
      on(b, "pointerleave", () => {
        x(0);
        y(0);
      });
    });

    return () => off.forEach((f) => f());
  });

  /* phones and tablets: the statement lights up as it scrolls by, nothing is pinned */
  mm.add("not ((pointer: fine) and (min-width: 900px))", () => {
    if (statement && words.length)
      gsap.to(words, {
        opacity: 1,
        stagger: 0.1,
        ease: "none",
        scrollTrigger: {
          trigger: statement,
          start: "top 85%",
          end: "bottom 40%",
          scrub: 0.4,
        },
      });
  });

  // the pins above add scroll distance; triggers made earlier must measure again, in page order
  ScrollTrigger.sort();
  ScrollTrigger.refresh();
}
