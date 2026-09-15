import { useState, useEffect, useLayoutEffect, useRef } from "react";
import { useTheme } from "./context/ThemeContext";
import { UI } from "./data/translations";
import { useBreakpoint } from "./hooks/useBreakpoint";
import { useContent } from "./hooks/useContent";
import { useLanguage } from "./context/LanguageContext";
import { BLUEPRINT_AURA_BG, CV_URL, LINKEDIN_URL } from "./data/constants";
import {
  ProgressBar,
  Reveal,
  DownloadIcon,
} from "./components/UI";
import Navbar from "./components/Navbar";
import Hero from "./components/Hero";
import ProjectCard from "./components/ProjectCard";
import HoneycombGrid from "./components/HoneycombGrid";
import About, { GallerySection } from "./components/About";
import Experience from "./components/Experience";
import Footer from "./components/Footer";
import ProjectPage from "./components/ProjectPage";
import LegalPage from "./components/LegalPage";
import MotifSVG from "./components/MotifSVG";
import HexScene from "./components/HexScene";
import { hasWebGL, prefersReducedMotion } from "./utils/webgl";
import {
  COVER_MS,
  EXIT_DOM_SPREAD_S,
  EXIT_MS,
  PAUSE_MS,
  REVEAL_MS,
} from "./utils/projectTransition";

const ABOUT_MOTIF_SIZE = { width: 432, height: 432 };


const FILTER_ALIASES = {
  UI: ["UI", "UI design", "UI Design"],
  UX: ["UX", "UX design", "UX Design"],
  "User Research": ["User Research", "UX Research"],
  Discovery: ["Discovery"],
  "Design system": ["Design system", "Design System"],
  "UI Kit": ["UI Kit", "UI Kits"],
  Figma: ["Figma"],
  Prototypage: ["Prototypage", "Prototype", "Prototypes", "Prototyping"],
  Wireframe: ["Wireframe", "Wireframes"],
  "Mobile first": ["Mobile first", "Responsive"],
};

function normalizeValue(value) {
  return value.toLowerCase().replace(/[’']/g, "").trim();
}

function projectMatchesFilter(project, filter, allLabel) {
  if (filter === allLabel) return true;

  const aliases = FILTER_ALIASES[filter] || [filter];
  const projectTerms = [project.tag, project.subtitle, ...project.tasks].map(normalizeValue);

  return aliases.some((alias) => {
    const normalizedAlias = normalizeValue(alias);
    return projectTerms.some((term) => term.includes(normalizedAlias));
  });
}

function SwitchGroup({ children, label }) {
  const { tokens: T, theme } = useTheme();
  const switchBg = theme === "dark" ? "rgba(255,255,255,0.07)" : T.surfaceAlt;
  const switchBorder = theme === "dark" ? "rgba(255,255,255,0.18)" : T.border;

  return (
    <div
      role="group"
      aria-label={label}
      style={{
        padding: 4,
        borderRadius: 999,
        border: "1px solid transparent",
        background: `
          linear-gradient(${switchBg}, ${switchBg}) padding-box,
          linear-gradient(to right, transparent, ${switchBorder} 14%, ${switchBorder} 86%, transparent) border-box
        `,
        display: "inline-flex",
        alignItems: "center",
        gap: 2,
      }}
    >
      {children}
    </div>
  );
}

function SwitchBtn({ active, onClick, children, ariaLabel }) {
  const { tokens: T, theme } = useTheme();
  const isDark = theme === "dark";
  const switchText = isDark ? "rgba(255,255,255,0.92)" : T.text;
  const switchMuted = isDark ? "rgba(255,255,255,0.38)" : T.textLight;

  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={ariaLabel}
      onClick={onClick}
      style={{
        fontFamily: "'Work Sans', sans-serif",
        fontSize: 11,
        fontWeight: active ? 700 : 600,
        textTransform: "uppercase",
        letterSpacing: "0.06em",
        padding: "7px 12px",
        borderRadius: 999,
        border: "none",
        background: active ? (isDark ? "rgba(255,255,255,0.12)" : T.surface) : "transparent",
        color: active ? switchText : switchMuted,
        cursor: "pointer",
        transition: "background .25s ease, color .25s ease, box-shadow .25s ease",
        display: "inline-flex",
        alignItems: "center",
        gap: 5,
        boxShadow: active && !isDark ? "0 1px 2px rgba(0,0,0,0.05)" : "none",
        lineHeight: 1,
      }}
    >
      {children}
    </button>
  );
}

function HomePage({ onNavigate, exitOrigin, cellsRef, labelHoverRef }) {
  const [loaded, setLoaded] = useState(false);
  const { isMobile, isTablet } = useBreakpoint();
  const { projects } = useContent();
  const { lang, toggle: toggleLang } = useLanguage();
  const { tokens: T, theme, toggle: toggleTheme } = useTheme();
  const th = UI[lang].hero;
  const rootRef = useRef(null);

  // Sortie vers un projet : chaque bloc s'efface avec un délai proportionnel
  // à sa distance au point de clic (règles CSS [data-exiting] dans
  // global.css). Posé avant le paint, en même temps que l'attribut.
  useLayoutEffect(() => {
    if (!exitOrigin || !rootRef.current) return;
    const farthest = Math.hypot(
      Math.max(exitOrigin.x, window.innerWidth - exitOrigin.x),
      Math.max(exitOrigin.y, window.innerHeight - exitOrigin.y)
    );
    rootRef.current.querySelectorAll("[data-exit-wave]").forEach((el) => {
      const r = el.getBoundingClientRect();
      const d = Math.hypot(r.left + r.width / 2 - exitOrigin.x, r.top + r.height / 2 - exitOrigin.y);
      el.style.setProperty("--exit-delay", `${((d / farthest) * EXIT_DOM_SPREAD_S).toFixed(3)}s`);
    });
  }, [exitOrigin]);

  useEffect(() => {
    const timer = window.setTimeout(() => setLoaded(true), 80);
    return () => window.clearTimeout(timer);
  }, []);

  const anim = (delay) => ({
    opacity: loaded ? 1 : 0,
    transform: loaded ? "translateY(0)" : "translateY(24px)",
    transition: `opacity .8s cubic-bezier(.22,1,.36,1) ${delay}s, transform .8s cubic-bezier(.22,1,.36,1) ${delay}s`,
  });

  const cvBtnBackground = `
    linear-gradient(${T.surface}, ${T.surface}) padding-box,
    linear-gradient(to right, transparent, rgba(51,51,51,0.16) 14%, rgba(51,51,51,0.16) 86%, transparent) border-box
  `;

  if (isMobile) {
    /* ── Layout mobile : scrollable ── */
    return (
      <div style={{ minHeight: "100vh", background: T.bg }}>

        {/* Identité + switchers */}
        <div style={{ padding: "28px 20px 20px", display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
          <div>
            <span style={{
              fontFamily: "'Work Sans', sans-serif",
              fontSize: 10, letterSpacing: "0.38em", textTransform: "uppercase",
              color: T.accent, fontWeight: 400,
              display: "flex", alignItems: "center", gap: 8, marginBottom: 8,
            }}>
              <span style={{ width: 16, height: 1, background: T.accent, display: "inline-block" }} />
              {th.role}
            </span>
            <h1 style={{ margin: 0, lineHeight: 0.95 }}>
              <span style={{ display: "block", fontFamily: "'Work Sans', sans-serif", fontWeight: 100, fontSize: "clamp(30px, 9vw, 42px)", textTransform: "uppercase", letterSpacing: "0.09em", color: T.text }}>ANTHONIN</span>
              <span style={{ display: "block", fontFamily: "'Work Sans', sans-serif", fontWeight: 800, fontSize: "clamp(30px, 9vw, 42px)", textTransform: "uppercase", letterSpacing: "0.02em", color: T.accent }}>SAUTET</span>
            </h1>
          </div>
          {/* Switches compact */}
          <div style={{ display: "flex", flexDirection: "column", gap: 8, alignItems: "flex-end", paddingTop: 4 }}>
            <SwitchGroup label="Theme switcher">
              {[{ value: "light", icon: "☀️" }, { value: "dark", icon: "🌙" }].map(({ value, icon }) => (
                <SwitchBtn key={value} active={theme === value} onClick={() => { if (theme !== value) toggleTheme(); }}>
                  <span style={{ fontSize: 12, lineHeight: 1 }}>{icon}</span>
                </SwitchBtn>
              ))}
            </SwitchGroup>
            <SwitchGroup label="Language switcher">
              {["fr", "en"].map((l) => (
                <SwitchBtn key={l} active={lang === l} onClick={() => { if (lang !== l) toggleLang(); }}>
                  {l.toUpperCase()}
                </SwitchBtn>
              ))}
            </SwitchGroup>
          </div>
        </div>

        {/* Projets — full-width stacked */}
        <div style={{ display: "flex", flexDirection: "column", gap: 10, padding: "8px 12px 0" }}>
          {projects.filter(p => !p.parentId).map((p, i) => (
            <ProjectCard key={p.id} project={p} index={i} onNavigate={onNavigate} hexWatermark />
          ))}
        </div>

        {/* Bas de page — liens + mentions légales */}
        <div style={{ padding: "48px 24px 40px", display: "flex", flexDirection: "column", gap: 16 }}>
          <a
            href={CV_URL}
            download
            style={{
              fontFamily: "'Work Sans', sans-serif",
              fontSize: "clamp(22px, 6vw, 32px)",
              fontWeight: 100, letterSpacing: "0.28em", textTransform: "uppercase",
              color: T.textMuted, textDecoration: "none",
              display: "inline-flex", alignItems: "center", gap: 12,
            }}
          >
            {th.cta4} <span style={{ display: "inline-flex" }}><DownloadIcon /></span>
          </a>
          <a
            href={LINKEDIN_URL}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              fontFamily: "'Work Sans', sans-serif",
              fontSize: "clamp(22px, 6vw, 32px)",
              fontWeight: 100, letterSpacing: "0.28em", textTransform: "uppercase",
              color: T.textMuted, textDecoration: "none",
              display: "inline-flex", alignItems: "center", gap: 12,
            }}
          >
            LinkedIn
          </a>
          <a
            href="/about"
            onClick={(e) => { e.preventDefault(); onNavigate("/about"); }}
            style={{
              fontFamily: "'Work Sans', sans-serif",
              fontSize: "clamp(24px, 6.5vw, 36px)",
              fontWeight: 800, letterSpacing: "-0.02em", textTransform: "uppercase",
              color: T.text, textDecoration: "none",
              display: "inline-flex", alignItems: "center", gap: 12,
            }}
          >
            {th.parcours}
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12h14M12 5l7 7-7 7" />
            </svg>
          </a>
          <div style={{
            marginTop: 24,
            paddingTop: 20,
            borderTop: `1px solid ${T.border}`,
          }}>
            <a
              href="/legal"
              onClick={(e) => { e.preventDefault(); onNavigate("/legal"); }}
              style={{
                fontFamily: "'Work Sans', sans-serif",
                fontSize: 10, letterSpacing: "0.38em", textTransform: "uppercase",
                color: T.textMuted, fontWeight: 400, textDecoration: "none",
              }}
            >
              {UI[lang].footer.legal}
            </a>
          </div>
        </div>
      </div>
    );
  }

  if (isTablet) {
    /* ── Layout tablette : 3 colonnes, honeycomb élargi ── */
    return (
      <div ref={rootRef} data-exiting={exitOrigin ? "" : undefined} style={{
        height: "100vh",
        display: "grid",
        gridTemplateColumns: "14% 72% 14%",
        overflow: "hidden",
        position: "relative",
      }}>
        {/* Fond 3D : voir HomeBackdrop (monté au niveau de l'App). */}

        {/* Col gauche : identité compacte */}
        <div style={{
          position: "relative", zIndex: 1,
          display: "flex", flexDirection: "column",
          justifyContent: "space-between",
          padding: "40px 16px 40px 24px",
        }}>
          <div data-exit-wave style={anim(0.2)}>
            <span style={{
              fontFamily: "'Work Sans', sans-serif",
              fontSize: "clamp(8px, 0.65vw, 10px)",
              letterSpacing: "0.4em", textTransform: "uppercase",
              color: T.accent, fontWeight: 400,
              display: "flex", alignItems: "center", gap: 10,
            }}>
              <span style={{ width: 18, height: 1, background: T.accent, display: "inline-block", flexShrink: 0 }} />
              {th.role}
            </span>
            <div style={{ ...anim(0.28), marginTop: 10 }}>
              <h1 style={{ margin: 0, lineHeight: 0.95 }}>
                <span style={{ display: "block", fontFamily: "'Work Sans', sans-serif", fontWeight: 100, fontSize: "clamp(22px, 2.4vw, 34px)", textTransform: "uppercase", letterSpacing: "0.11em", color: T.text }}>ANTHONIN</span>
                <span style={{ display: "block", fontFamily: "'Work Sans', sans-serif", fontWeight: 800, fontSize: "clamp(22px, 2.4vw, 34px)", textTransform: "uppercase", letterSpacing: "0.03em", color: T.accent }}>SAUTET</span>
              </h1>
            </div>
          </div>
          <div data-exit-wave style={anim(0.5)}>
            <a
              href="/legal"
              onClick={(e) => { e.preventDefault(); onNavigate("/legal"); }}
              style={{
                fontFamily: "'Work Sans', sans-serif", fontSize: 10,
                letterSpacing: "0.34em", textTransform: "uppercase",
                color: T.textMuted, fontWeight: 400, textDecoration: "none",
              }}
              onMouseEnter={(e) => { e.currentTarget.style.color = T.accent; }}
              onMouseLeave={(e) => { e.currentTarget.style.color = T.textMuted; }}
            >
              {UI[lang].footer.legal}
            </a>
          </div>
        </div>

        {/* Col centrale : honeycomb élargi — pointerEvents none : sinon cette
            boîte de centrage capte les clics avant le motif 3D d'arrière-plan
            ou les cartes projet (qui réaffirment "auto" elles-mêmes). */}
        <div style={{ ...anim(0.1), position: "relative", zIndex: 1, display: "flex", alignItems: "center", justifyContent: "center", pointerEvents: "none" }}>
          <HoneycombGrid projects={projects.filter(p => !p.parentId)} onNavigate={onNavigate} cellsRef={cellsRef} labelHoverRef={labelHoverRef} widthVw={68} showLabels={false} />
        </div>

        {/* Col droite : switches + liens */}
        <div style={{
          position: "relative", zIndex: 1,
          display: "flex", flexDirection: "column",
          justifyContent: "space-between", alignItems: "flex-end",
          padding: "36px 24px 40px 16px",
        }}>
          <div data-exit-wave style={{ display: "flex", flexDirection: "column", gap: 10, alignItems: "flex-end", ...anim(0.3) }}>
            <SwitchGroup label="Theme switcher">
              {[{ value: "light", icon: "☀️" }, { value: "dark", icon: "🌙" }].map(({ value, icon }) => (
                <SwitchBtn key={value} active={theme === value} onClick={() => { if (theme !== value) toggleTheme(); }}>
                  <span style={{ fontSize: 12, lineHeight: 1 }}>{icon}</span>
                </SwitchBtn>
              ))}
            </SwitchGroup>
            <SwitchGroup label="Language switcher">
              {["fr", "en"].map((l) => (
                <SwitchBtn key={l} active={lang === l} onClick={() => { if (lang !== l) toggleLang(); }}>
                  {l.toUpperCase()}
                </SwitchBtn>
              ))}
            </SwitchGroup>
          </div>
          <div data-exit-wave style={{ ...anim(0.45), display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 12 }}>
            <a
              href={CV_URL}
              download
              style={{
                fontFamily: "'Work Sans', sans-serif", fontSize: "clamp(13px, 1.4vw, 18px)",
                fontWeight: 100, letterSpacing: "0.26em", color: T.textMuted,
                textDecoration: "none", textTransform: "uppercase",
                display: "inline-flex", alignItems: "center", gap: 10,
                transition: "color .25s ease",
              }}
              onMouseEnter={(e) => { e.currentTarget.style.color = T.accent; }}
              onMouseLeave={(e) => { e.currentTarget.style.color = T.textMuted; }}
            >
              {th.cta4} <span style={{ display: "inline-flex" }}><DownloadIcon /></span>
            </a>
            <a
              href={LINKEDIN_URL}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                fontFamily: "'Work Sans', sans-serif", fontSize: "clamp(13px, 1.4vw, 18px)",
                fontWeight: 100, letterSpacing: "0.26em", color: T.textMuted,
                textDecoration: "none", textTransform: "uppercase",
                display: "inline-flex", alignItems: "center", gap: 10,
                transition: "color .25s ease",
              }}
              onMouseEnter={(e) => { e.currentTarget.style.color = T.accent; }}
              onMouseLeave={(e) => { e.currentTarget.style.color = T.textMuted; }}
            >
              LinkedIn
            </a>
            <a
              href="/about"
              onClick={(e) => {
                e.preventDefault();
                onNavigate("/about", { transition: { type: "about", label: th.parcours, rect: e.currentTarget.getBoundingClientRect() } });
              }}
              style={{
                fontFamily: "'Work Sans', sans-serif", fontSize: "clamp(14px, 1.5vw, 20px)",
                fontWeight: 800, letterSpacing: "-0.02em", color: T.text,
                textDecoration: "none", textTransform: "uppercase",
                display: "inline-flex", alignItems: "center", gap: 10,
                transition: "color .25s ease",
              }}
              onMouseEnter={(e) => { e.currentTarget.style.color = T.accent; }}
              onMouseLeave={(e) => { e.currentTarget.style.color = T.text; }}
            >
              {th.parcours}
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 12h14M12 5l7 7-7 7" />
              </svg>
            </a>
          </div>
        </div>
      </div>
    );
  }

  /* ── Layout desktop : 3 colonnes 100vh ── */
  return (
    <div
      ref={rootRef}
      data-exiting={exitOrigin ? "" : undefined}
      style={{
        height: "100vh",
        display: "grid",
        gridTemplateColumns: "24% 52% 24%",
        overflow: "hidden",
        position: "relative",
      }}
    >
      {/* Fond 3D : voir HomeBackdrop (monté au niveau de l'App). */}

      {/* ── Colonne gauche : identité ── */}
      <div
        style={{
          position: "relative",
          zIndex: 1,
          display: "flex",
          flexDirection: "column",
          justifyContent: "flex-start",
          padding: "48px 32px 48px 48px",
        }}
      >
        {/* "Product Designer" — label premium */}
        <div data-exit-wave style={anim(0.2)}>
          <span style={{
            fontFamily: "'Work Sans', sans-serif",
            fontSize: "clamp(9px, 0.68vw, 11px)",
            letterSpacing: "0.42em",
            textTransform: "uppercase",
            color: T.accent,
            fontWeight: 400,
            display: "flex",
            alignItems: "center",
            gap: 14,
          }}>
            <span style={{ width: 28, height: 1, background: T.accent, display: "inline-block", flexShrink: 0 }} />
            {th.role}
          </span>
        </div>

        {/* ANTHONIN SAUTET — contraste ultralight / ultrabold */}
        <div data-exit-wave style={{ ...anim(0.32), marginTop: 14 }}>
          <h1 style={{ margin: 0, lineHeight: 0.95 }}>
            <span style={{
              display: "block",
              fontFamily: "'Work Sans', sans-serif",
              fontWeight: 100,
              fontSize: "clamp(38px, 3.6vw, 58px)",
              textTransform: "uppercase",
              letterSpacing: "0.11em",
              color: T.text,
            }}>
              ANTHONIN
            </span>
            <span style={{
              display: "block",
              fontFamily: "'Work Sans', sans-serif",
              fontWeight: 800,
              fontSize: "clamp(38px, 3.6vw, 58px)",
              textTransform: "uppercase",
              letterSpacing: "0.03em",
              color: T.accent,
            }}>
              SAUTET
            </span>
          </h1>
        </div>

        {/* Mentions légales — bas de colonne */}
        <div data-exit-wave style={{ ...anim(0.55), marginTop: "auto" }}>
          <a
            href="/legal"
            onClick={(e) => { e.preventDefault(); onNavigate("/legal"); }}
            style={{
              fontFamily: "'Work Sans', sans-serif",
              fontSize: 11,
              letterSpacing: "0.38em",
              textTransform: "uppercase",
              color: T.textMuted,
              fontWeight: 400,
              textDecoration: "none",
              transition: "color .25s ease",
            }}
            onMouseEnter={(e) => { e.currentTarget.style.color = T.accent; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = T.textMuted; }}
          >
            {UI[lang].footer.legal}
          </a>
        </div>
      </div>

      {/* ── Colonne centrale : grille hexagonale 2-3-2 — pointerEvents none :
          sinon cette boîte de centrage capte les clics avant le motif 3D
          d'arrière-plan ou les cartes projet (qui réaffirment "auto"). ── */}
      <div style={{ ...anim(0.1), position: "relative", zIndex: 1, display: "flex", alignItems: "center", justifyContent: "center", pointerEvents: "none" }}>
        <HoneycombGrid projects={projects.filter(p => !p.parentId)} onNavigate={onNavigate} cellsRef={cellsRef} labelHoverRef={labelHoverRef} />
      </div>

      {/* ── Colonne droite : switches + CV + Mon Parcours ── */}
      <div
        style={{
          position: "relative",
          zIndex: 1,
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          alignItems: "flex-end",
          padding: "40px 48px 48px 32px",
        }}
      >
        {/* Switches en haut, alignés à droite */}
        <div data-exit-wave style={{ display: "flex", flexDirection: "column", gap: 10, alignItems: "flex-end", ...anim(0.3) }}>
          <SwitchGroup label="Theme switcher">
            {[
              { value: "light", icon: "☀️", label: "Mode clair" },
              { value: "dark",  icon: "🌙", label: "Mode sombre" },
            ].map(({ value, icon, label }) => (
              <SwitchBtn
                key={value}
                active={theme === value}
                onClick={() => { if (theme !== value) toggleTheme(); }}
                ariaLabel={label}
              >
                <span style={{ fontSize: 13, lineHeight: 1 }}>{icon}</span>
              </SwitchBtn>
            ))}
          </SwitchGroup>

          <SwitchGroup label="Language switcher">
            {["fr", "en"].map((optionLang) => (
              <SwitchBtn
                key={optionLang}
                active={lang === optionLang}
                onClick={() => { if (lang !== optionLang) toggleLang(); }}
                ariaLabel={optionLang === "fr" ? "Français" : "English"}
              >
                {optionLang.toUpperCase()}
              </SwitchBtn>
            ))}
          </SwitchGroup>
        </div>

        {/* CV + LinkedIn + Mon Parcours en bas, alignés à droite */}
        <div data-exit-wave style={{ ...anim(0.45), display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 16 }}>
          {/* CV */}
          <a
            href={CV_URL}
            download
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 12,
              fontFamily: "'Work Sans', sans-serif",
              fontSize: 24,
              fontWeight: 100,
              letterSpacing: "0.28em",
              color: T.textMuted,
              textDecoration: "none",
              textTransform: "uppercase",
              transition: "color .25s ease, gap .25s ease",
            }}
            onMouseEnter={(e) => { e.currentTarget.style.color = T.accent; e.currentTarget.style.gap = "16px"; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = T.textMuted; e.currentTarget.style.gap = "12px"; }}
          >
            {th.cta4}
            <span style={{ display: "inline-flex", alignItems: "center" }}><DownloadIcon /></span>
          </a>

          {/* LinkedIn */}
          <a
            href={LINKEDIN_URL}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 12,
              fontFamily: "'Work Sans', sans-serif",
              fontSize: 24,
              fontWeight: 100,
              letterSpacing: "0.28em",
              color: T.textMuted,
              textDecoration: "none",
              textTransform: "uppercase",
              transition: "color .25s ease, gap .25s ease",
            }}
            onMouseEnter={(e) => { e.currentTarget.style.color = T.accent; e.currentTarget.style.gap = "16px"; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = T.textMuted; e.currentTarget.style.gap = "12px"; }}
          >
            LinkedIn
            {/* Icône "ouvre dans un nouvel onglet" */}
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
              <polyline points="15 3 21 3 21 9" />
              <line x1="10" y1="14" x2="21" y2="3" />
            </svg>
          </a>

          {/* Mon Parcours — display bold */}
          <a
            href="/about"
            onClick={(e) => {
              e.preventDefault();
              const rect = e.currentTarget.getBoundingClientRect();
              onNavigate("/about", {
                transition: {
                  type: "about",
                  label: th.parcours,
                  rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
                },
              });
            }}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 14,
              fontFamily: "'Work Sans', sans-serif",
              fontSize: "clamp(20px, 2.1vw, 32px)",
              fontWeight: 800,
              letterSpacing: "-0.02em",
              color: T.text,
              textDecoration: "none",
              textTransform: "uppercase",
              transition: "color .25s ease, gap .25s ease",
            }}
            onMouseEnter={(e) => { e.currentTarget.style.color = T.accent; e.currentTarget.style.gap = "20px"; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = T.text; e.currentTarget.style.gap = "14px"; }}
          >
            {th.parcours}
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12h14M12 5l7 7-7 7" />
            </svg>
          </a>
        </div>
      </div>
    </div>
  );
}

// Fond 3D de l'accueil — pavage du motif sur tout le hero, calé sur la trame
// du honeycomb. Monté au niveau de l'App plutôt que dans HomePage : pendant la
// transition vers un projet, il survit à la navigation et passe au-dessus de
// la page : il y pose le voile de la pause et rejoue l'onde inversée, où ses
// pièces percent le voile sur la page de destination (voir HexCanvas). Sur une
// page projet, il attend en sommeil, invisible, qu'une transition le réveille.
function HomeBackdrop({ cellsRef, labelHoverRef, transition, dormant }) {
  const { tokens: T } = useTheme();
  // Au-dessus du contenu dès le clic quand on part d'une page projet (ses
  // pièces la recouvrent), après l'effacement quand on part de l'accueil.
  const aboveContent = transition && (transition.from === "page" || transition.phase !== "exit");
  return (
    <div
      data-reveal-stage={aboveContent ? "" : undefined}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: aboveContent ? 310 : 0,
        pointerEvents: "none",
        visibility: dormant ? "hidden" : "visible",
      }}
    >
      <HexScene
        color={T.accent}
        bgColor={T.bg}
        cellsRef={cellsRef}
        labelHoverRef={labelHoverRef}
        exitOrigin={transition?.origin ?? null}
        exitMode={transition?.from === "page" ? "cover" : "home"}
        veiled={Boolean(transition) && transition.phase !== "exit"}
        revealStart={transition?.phase === "reveal" ? transition.revealStart : null}
        dormant={dormant}
        fallback={null}
      />
    </div>
  );
}

function RouteTransition({ transition }) {
  const { tokens: T, theme } = useTheme();
  if (!transition) return null;

  // Ondes accueil ↔ projet : tout se joue dans le fond 3D (voir HomeBackdrop).
  if (transition.type === "wave") return null;

  if (transition.type === "about") {
    const { phase, rect, label } = transition;
    const expanded = phase !== "idle";
    const faded = phase === "fade";
    const curve = "cubic-bezier(.52,0,.24,1)";

    return (
      <div
        aria-hidden="true"
        style={{
          position: "fixed",
          left: expanded ? 0 : rect.left,
          top: expanded ? 0 : rect.top,
          width: expanded ? "100vw" : rect.width,
          height: expanded ? "100vh" : rect.height,
          borderRadius: expanded ? 0 : 999,
          background: theme === "dark"
            ? "linear-gradient(180deg, rgba(17,24,39,0.97) 0%, rgba(10,15,28,0.98) 100%)"
            : "linear-gradient(180deg, rgba(250,250,248,0.96) 0%, rgba(245,243,239,0.98) 100%)",
          zIndex: 300,
          pointerEvents: "none",
          overflow: "hidden",
          opacity: faded ? 0 : 1,
          transform: faded ? "scale(1.008)" : "scale(1)",
          transition: [
            `left .72s ${curve}`,
            `top .72s ${curve}`,
            `width .72s ${curve}`,
            `height .72s ${curve}`,
            `border-radius .72s ${curve}`,
            "opacity .5s ease-out",
            "transform .5s ease-out",
          ].join(", "),
          boxShadow: expanded
            ? "0 26px 80px rgba(51,51,51,0.1)"
            : "0 12px 36px rgba(51,51,51,0.08)",
        }}
      >
        <div
          style={{
            position: "absolute",
            inset: 0,
            backgroundImage: BLUEPRINT_AURA_BG,
            opacity: expanded ? 0.34 : 0.18,
            maskImage: "radial-gradient(circle at 78% 18%, black 0%, black 28%, transparent 68%)",
            WebkitMaskImage: "radial-gradient(circle at 78% 18%, black 0%, black 28%, transparent 68%)",
            transition: `opacity .6s ${curve}`,
          }}
        />
        <HexScene
          color="#D9D4CC"
          cameraDistance={9}
          fixedSize={ABOUT_MOTIF_SIZE}
          style={{
            position: "absolute",
            top: 92,
            right: -108,
            width: 432,
            height: 432,
            mixBlendMode: "multiply",
            opacity: expanded ? 0.24 : 0.12,
            transition: `opacity .6s ${curve}`,
          }}
          fallback={
            <MotifSVG
              size={432}
              color="#D9D4CC"
              opacity={expanded ? 0.24 : 0.12}
              outerOpacity={expanded ? 0.14 : 0.08}
              style={{
                position: "absolute",
                top: 92,
                right: -108,
                filter:
                  "drop-shadow(1px 1px 0 rgba(255,255,255,0.82)) drop-shadow(-1px -1px 0 rgba(176,168,156,0.16))",
                mixBlendMode: "multiply",
                transition: `opacity .6s ${curve}`,
              }}
            />
          }
        />
        <div
          style={{
            position: "absolute",
            inset: 0,
            background:
              "linear-gradient(180deg, rgba(255,255,255,0.42) 0%, rgba(255,255,255,0) 22%, rgba(217,212,204,0.05) 100%)",
          }}
        />
        <div
          style={{
            position: "absolute",
            left: "50%",
            top: "50%",
            transform: "translate(-50%, -50%)",
            color: T.text,
            fontFamily: "'Work Sans', sans-serif",
            fontSize: "clamp(28px, 5vw, 54px)",
            fontWeight: 600,
            letterSpacing: "-0.02em",
            whiteSpace: "nowrap",
            opacity: faded ? 0 : expanded ? 1 : 0,
            transition: `opacity .4s ease-in-out ${expanded && !faded ? "0.2s" : "0s"}`,
          }}
        >
          {label}
        </div>
      </div>
    );
  }

  return null;
}

function BackToTopButton({ visible }) {
  const { lang } = useLanguage();
  const t = UI[lang].common;

  return (
    <button
      type="button"
      aria-label={t.backToTop}
      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      style={{
        position: "fixed",
        right: 32,
        bottom: 32,
        zIndex: 90,
        width: 52,
        height: 52,
        borderRadius: 999,
        border: "1px solid transparent",
        background: `
          linear-gradient(180deg, rgba(26,75,92,0.94) 0%, rgba(26,75,92,0.84) 100%) padding-box,
          linear-gradient(to right, transparent, rgba(255,255,255,0.18) 14%, rgba(255,255,255,0.18) 86%, transparent) border-box
        `,
        color: "#fff",
        cursor: "pointer",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        boxShadow:
          "0 8px 18px rgba(26,75,92,0.16), inset 0 1px 0 rgba(255,255,255,0.2), inset 0 -1px 0 rgba(255,255,255,0.08)",
        backdropFilter: "blur(12px) saturate(135%)",
        WebkitBackdropFilter: "blur(12px) saturate(135%)",
        opacity: visible ? 1 : 0,
        transform: visible ? "translateY(0)" : "translateY(12px)",
        pointerEvents: visible ? "auto" : "none",
        transition: "opacity .25s ease, transform .25s ease",
      }}
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="m18 15-6-6-6 6" />
      </svg>
    </button>
  );
}

export default function App() {
  const [activeSection, setActiveSection] = useState("");
  const [currentPath, setCurrentPath] = useState(window.location.pathname || "/");
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [routeTransition, setRouteTransition] = useState(null);
  // Cellules du honeycomb (le fond 3D cale son motif central sur la cellule du
  // milieu et pave ses copies sur la même trame) et carte survolée avec le
  // côté de son étiquette (le fond efface l'hex où s'affiche le texte).
  const homeCellsRef = useRef([]);
  const labelHoverRef = useRef(null);

  const { isMobile, isTablet } = useBreakpoint();
  const { lang } = useLanguage();
  const { projects } = useContent();
  const transitionTimers = useRef([]);

  // Sur une page projet, le fond 3D est monté d'avance, invisible et en
  // sommeil, pour qu'un retour ou un changement de projet démarre sans le coût
  // d'initialisation WebGL — avec un délai, pour ne pas le faire payer au
  // chargement de la page. `backdropPath` = page projet où il peut dormir.
  const [backdropPath, setBackdropPath] = useState(null);
  useEffect(() => {
    if (isMobile || !currentPath.startsWith("/projects/") || backdropPath === currentPath) return;
    const timer = window.setTimeout(() => setBackdropPath(currentPath), 1200);
    return () => window.clearTimeout(timer);
  }, [currentPath, isMobile, backdropPath]);

  useEffect(() => {
    return () => {
      transitionTimers.current.forEach((timer) => window.clearTimeout(timer));
    };
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      setCurrentPath(window.location.pathname || "/");
      const hash = window.location.hash;

      if (!hash) {
        window.scrollTo({ top: 0, behavior: "auto" });
        return;
      }

      window.requestAnimationFrame(() => {
        const target = document.getElementById(hash.slice(1));
        if (target) {
          target.scrollIntoView({ behavior: "auto", block: "start" });
        }
      });
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  useEffect(() => {
    if (currentPath !== "/") {
      setActiveSection("");
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) setActiveSection(e.target.id);
        });
      },
      { threshold: 0.25 }
    );

    ["hero", "projects", "experience"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, [currentPath]);

  useEffect(() => {
    const enabled = !isMobile && (currentPath === "/" || currentPath.startsWith("/projects/"));

    if (!enabled) {
      setShowBackToTop(false);
      return undefined;
    }

    const handleScroll = () => {
      setShowBackToTop(window.scrollY > 320);
    };

    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });

    return () => window.removeEventListener("scroll", handleScroll);
  }, [currentPath, isMobile]);

  useEffect(() => {
    if (currentPath === "/about") {
      document.title = lang === "en" ? "About | Anthonin Sautet" : "À propos | Anthonin Sautet";
    } else if (currentPath === "/legal") {
      document.title = lang === "en" ? "Legal notice | Anthonin Sautet" : "Mentions légales | Anthonin Sautet";
    } else if (currentPath.startsWith("/projects/")) {
      const id = currentPath.replace("/projects/", "");
      const project = projects.find((item) => item.id === id);
      document.title = project ? `${project.title} | Anthonin Sautet` : "Anthonin Sautet";
    } else {
      document.title = "Anthonin Sautet";
    }
  }, [currentPath, lang, projects]);

  const applyNavigation = (path) => {
    const [pathname, hash = ""] = path.split("#");
    const normalizedPath = pathname || "/";
    const nextUrl = hash ? `${normalizedPath}#${hash}` : normalizedPath;
    const currentUrl = `${currentPath}${window.location.hash}`;

    if (nextUrl === currentUrl) return;

    window.history.pushState({}, "", nextUrl);
    setCurrentPath(normalizedPath);

    if (!hash) {
      window.scrollTo({ top: 0, behavior: "auto" });
      return;
    }

    window.requestAnimationFrame(() => {
      const target = document.getElementById(hash);
      if (target) {
        target.scrollIntoView({ behavior: "auto", block: "start" });
      }
    });
  };

  const navigate = (path, options = {}) => {
    const transition = options.transition;
    // Ondes : accueil → projet, projet → accueil, projet → autre projet.
    const shouldAnimateWave =
      transition?.type === "wave" &&
      !isMobile &&
      hasWebGL() &&
      !prefersReducedMotion() &&
      path !== currentPath &&
      ((currentPath === "/" && path.startsWith("/projects/")) ||
        (currentPath.startsWith("/projects/") && (path === "/" || path.startsWith("/projects/"))));
    const shouldAnimateAboutRoute =
      transition &&
      transition.type === "about" &&
      !isMobile &&
      currentPath === "/" &&
      path === "/about";

    if (routeTransition?.type === "wave") return; // une onde à la fois

    if (!shouldAnimateWave && !shouldAnimateAboutRoute) {
      applyNavigation(path);
      return;
    }

    if (shouldAnimateWave) {
      // Onde de choc depuis le point de clic vers l'écran uni, pause, puis
      // onde inversée où le motif reconstruit la page de destination (tout se
      // joue dans HomeBackdrop). Depuis l'accueil, ses pièces bleues et ses
      // blocs s'effacent (voir HomePage) ; depuis une page projet, des pièces
      // couleur de fond la recouvrent.
      transitionTimers.current.forEach((timer) => window.clearTimeout(timer));
      transitionTimers.current = [];

      const from = currentPath === "/" ? "home" : "page";
      // Arrivée sur un projet : le fond, déjà monté, y reste en sommeil.
      if (path.startsWith("/projects/")) setBackdropPath(path);
      const exitMs = from === "home" ? EXIT_MS : COVER_MS;
      const origin = { ...transition.origin, t: performance.now() };
      setRouteTransition({ type: "wave", from, phase: "exit", origin });

      // Voile plein, navigation dessous, pause, puis onde inversée (motif 3D
      // et voile sur la même horloge : revealStart).
      transitionTimers.current.push(
        window.setTimeout(() => {
          setRouteTransition((current) => (current ? { ...current, phase: "veil" } : current));
        }, exitMs)
      );
      transitionTimers.current.push(
        // Laisse au canvas une frame ou deux pour poser son voile.
        window.setTimeout(() => applyNavigation(path), exitMs + 60)
      );
      transitionTimers.current.push(
        window.setTimeout(() => {
          setRouteTransition((current) =>
            current ? { ...current, phase: "reveal", revealStart: performance.now() } : current
          );
        }, exitMs + PAUSE_MS)
      );
      transitionTimers.current.push(
        window.setTimeout(() => setRouteTransition(null), exitMs + PAUSE_MS + REVEAL_MS)
      );
      return;
    }

    if (shouldAnimateAboutRoute) {
      transitionTimers.current.forEach((timer) => window.clearTimeout(timer));
      transitionTimers.current = [];

      setRouteTransition({
        type: "about",
        phase: "idle",
        rect: transition.rect,
        label: transition.label,
      });

      // expand
      transitionTimers.current.push(
        window.setTimeout(() => {
          setRouteTransition((current) => (current ? { ...current, phase: "expand" } : current));
        }, 20)
      );

      // navigate pendant l'expansion
      transitionTimers.current.push(
        window.setTimeout(() => {
          applyNavigation(path);
        }, 380)
      );

      // fade 80ms après la fin de l'expansion
      transitionTimers.current.push(
        window.setTimeout(() => {
          setRouteTransition((current) => (current ? { ...current, phase: "fade" } : current));
        }, 820)
      );

      // cleanup après le fade (.5s)
      transitionTimers.current.push(
        window.setTimeout(() => {
          setRouteTransition(null);
        }, 1340)
      );

      return;
    }
  };

  const isDesktopHome = currentPath === "/";
  const waveTransition = routeTransition?.type === "wave" ? routeTransition : null;
  // Pas de fond 3D pendant les autres transitions : leur propre Canvas ne
  // s'initialise pas si un second tourne déjà (voir hexSlot.js).
  const showHomeBackdrop =
    !isMobile && (waveTransition || (!routeTransition && (currentPath === "/" || currentPath === backdropPath)));

  return (
    <>
      {showHomeBackdrop && (
        <HomeBackdrop
          cellsRef={homeCellsRef}
          labelHoverRef={labelHoverRef}
          transition={waveTransition}
          dormant={!waveTransition && currentPath !== "/"}
        />
      )}
      {!isDesktopHome && <ProgressBar />}
      {!isDesktopHome && (
        <Navbar
          activeSection={activeSection}
          currentPath={currentPath}
          onNavigate={navigate}
        />
      )}
      {currentPath === "/about" ? (
        <>
          <About />
          <Experience />
          <GallerySection />
        </>
      ) : currentPath === "/legal" ? (
        <LegalPage />
      ) : currentPath.startsWith("/projects/") ? (
        <ProjectPage
          projectId={currentPath.replace("/projects/", "")}
          onNavigate={navigate}
        />
      ) : (
        <HomePage
          onNavigate={navigate}
          exitOrigin={waveTransition?.from === "home" ? waveTransition.origin : null}
          cellsRef={homeCellsRef}
          labelHoverRef={labelHoverRef}
        />
      )}
      <RouteTransition transition={routeTransition} />
      <BackToTopButton visible={showBackToTop} />
    </>
  );
}
