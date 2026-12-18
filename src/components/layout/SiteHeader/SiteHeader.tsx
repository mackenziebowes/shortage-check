import { useEffect, useRef, useState } from "react";

export interface SiteHeaderProps {
  generatedLabel: string;
  generatedDay: string;
}

const SECTIONS = [
  { href: "#ladder", label: "R1–R8", mobileLabel: "R1–R8 ladder" },
  { href: "#ratio", label: "Ratio test", mobileLabel: "Ratio test" },
  { href: "#provinces", label: "Provinces", mobileLabel: "Provinces" },
  { href: "#long-view", label: "Long view", mobileLabel: "Long view" },
  { href: "#industries", label: "Industries", mobileLabel: "Industries" },
  { href: "#left-out", label: "Who’s left out", mobileLabel: "Who’s left out" },
  {
    href: "#claim-test",
    label: "Four questions",
    mobileLabel: "Four questions",
  },
] as const;

const MOBILE_SECTIONS = [
  ...SECTIONS,
  { href: "#method", label: "Method", mobileLabel: "Method & sources" },
] as const;

const SCROLLSPY_IDS = [
  "ladder",
  "ratio",
  "provinces",
  "long-view",
  "industries",
  "left-out",
  "claim-test",
  "method",
];

export function SiteHeader({ generatedLabel, generatedDay }: SiteHeaderProps) {
  const [open, setOpen] = useState(false);
  const [activeId, setActiveId] = useState("");
  const headerRef = useRef<HTMLElement | null>(null);
  const toggleRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    let ticking = false;
    const update = () => {
      ticking = false;
      let nextId = "";
      for (const id of SCROLLSPY_IDS) {
        const element = document.getElementById(id);
        if (element && element.getBoundingClientRect().top <= 190) nextId = id;
      }
      const atBottom =
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 4;
      if (atBottom) nextId = "method";
      setActiveId(nextId);
    };
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(update);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    update();
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        toggleRef.current?.focus();
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      if (
        headerRef.current &&
        !headerRef.current.contains(event.target as Node)
      )
        setOpen(false);
    };
    const onResize = () => {
      if (window.innerWidth > 1000) setOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("resize", onResize);
    };
  }, [open]);

  const currentFor = (href: string) =>
    activeId && href === `#${activeId}` ? "location" : undefined;

  return (
    <header className="site-header" id="site-header" ref={headerRef}>
      <div className="wrap header-inner">
        <a className="brand" href="#top" aria-label="The Shortage Check — home">
          <span className="brand-mark" aria-hidden="true">
            2.8
          </span>
          <span className="brand-text">
            <strong>The Shortage Check</strong>
            <em>Canada’s labour ledger</em>
          </span>
        </a>
        <nav className="nav" aria-label="Sections">
          {SECTIONS.map((section) => (
            <a
              key={section.href}
              href={section.href}
              aria-current={currentFor(section.href)}
            >
              {section.label}
            </a>
          ))}
        </nav>
        <a
          className="header-status"
          href="#method"
          aria-label="Data status and method"
          aria-current={activeId === "method" ? "location" : undefined}
        >
          <span className="status-dot" aria-hidden="true" />
          <span className="status-text">
            <span className="status-word">Updated </span>
            <span>{generatedLabel}</span>
          </span>
          <span className="status-short" aria-hidden="true">
            {generatedDay}
          </span>
        </a>
        <button
          type="button"
          className="nav-toggle"
          id="nav-toggle"
          ref={toggleRef}
          aria-expanded={open}
          aria-controls="mobile-nav"
          aria-label={open ? "Close section menu" : "Open section menu"}
          onClick={() => setOpen((value) => !value)}
        >
          <span className="nav-toggle-bars" aria-hidden="true" />
        </button>
      </div>
      <nav
        className="mobile-nav"
        id="mobile-nav"
        aria-label="Sections on this page"
        hidden={!open}
      >
        <div className="wrap mobile-nav-inner">
          {MOBILE_SECTIONS.map((section) => (
            <a
              key={section.href}
              href={section.href}
              aria-current={
                activeId === section.href.slice(1) ? "location" : undefined
              }
              onClick={() => setOpen(false)}
            >
              {section.mobileLabel}
            </a>
          ))}
        </div>
      </nav>
    </header>
  );
}
