import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { hasWebGL, prefersReducedMotion } from "../utils/webgl";
import { claimHexSlot } from "../utils/hexSlot";

const HexCanvas = lazy(() => import("./HexCanvas"));

/**
 * Champ de prismes hexagonaux en 3D — même motif que HexPattern/MotifSVG,
 * en volume. Se dégrade vers `fallback` sans WebGL, motion réduite, pendant
 * le chargement du chunk three.js, ou si une autre instance a la main (voir
 * hexSlot.js).
 *
 * La taille est mesurée nous-mêmes (ResizeObserver) et poussée dans une ref,
 * pas dans un state : le composant `lazy` monte une seule fois, sans jamais
 * dépendre d'un state qui bouge pendant une transition CSS width/height
 * animée (sinon son montage reste bloqué jusqu'à la fin de la transition).
 * HexCanvas applique la taille lui-même via useFrame/gl.setSize.
 *
 * `fixedSize` (optionnel) : quand le conteneur lui-même est la cible d'une
 * transition CSS width/height (ex. panneau de transition de page qui
 * s'agrandit), le navigateur peut retarder/throttler le ResizeObserver
 * jusqu'à la fin de l'animation — le Canvas resterait alors invisible tout
 * du long. Dans ce cas, on donne au Canvas une taille fixe connue à l'avance
 * (ex. la taille finale de l'écran) et c'est le conteneur CSS (via
 * overflow:hidden + position) qui se charge du cadrage, pas de resize du
 * WebGLRenderer pendant l'animation.
 *
 * Le survol souris est capté ici (DOM natif, pas le raycasting r3f) et
 * poussé dans une ref — la source de vérité pour "la souris est sur la
 * scène" ne doit rien devoir au state React.
 */
export default function HexScene({ fallback = null, style, fixedSize, ...props }) {
  const [enabled, setEnabled] = useState(false);
  const [demoted, setDemoted] = useState(false);
  const containerRef = useRef(null);
  const sizeRef = useRef(fixedSize || { width: 0, height: 0 });
  const pointerActiveRef = useRef(false);
  // Vitesse du curseur en px/s, calculée sur les horodatages RÉELS des
  // événements pointeur — pas par frame : un geste lent émet des événements
  // espacés, et un échantillonnage par frame lui prêterait la même vitesse
  // instantanée qu'un geste rapide.
  const pointerPxRef = useRef({ x: 0, y: 0, vx: 0, vy: 0, t: 0 });
  // Dernière activité souris au niveau de la FENÊTRE (pas seulement au-dessus
  // du canvas) : sinon bouger la souris ailleurs sur la page compterait comme
  // de l'inactivité et lancerait les animations automatiques.
  const lastActivityRef = useRef(performance.now());
  // Dernier clic n'importe où sur la page (px écran) : point d'impact de
  // l'onde de choc du motif.
  const clickRef = useRef({ x: 0, y: 0, t: 0 });

  useEffect(() => {
    setEnabled(hasWebGL() && !prefersReducedMotion());
  }, []);

  useEffect(() => {
    if (!enabled) return;
    return claimHexSlot(() => setDemoted(true));
  }, [enabled]);

  useEffect(() => {
    if (!enabled || demoted || fixedSize || !containerRef.current) return;
    const el = containerRef.current;
    const observer = new ResizeObserver((entries) => {
      const { width, height } = entries[0].contentRect;
      sizeRef.current = { width, height };
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [enabled, demoted, fixedSize]);

  useEffect(() => {
    if (!enabled || demoted || !containerRef.current) return;
    const el = containerRef.current;
    // Écoute au niveau de la FENÊTRE : le canvas est en fond, sous la typo,
    // les menus et les cartes, qui captent les événements avant lui. Le
    // curseur est "sur la scène" dès qu'il est dans le rectangle du conteneur.
    const onMove = (e) => {
      const p = pointerPxRef.current;
      const now = performance.now();
      lastActivityRef.current = now;
      const r = el.getBoundingClientRect();
      pointerActiveRef.current =
        e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      const dt = (now - p.t) / 1000;
      if (p.t && dt > 0 && dt < 0.2) {
        p.vx = (e.clientX - p.x) / dt;
        p.vy = (e.clientY - p.y) / dt;
      } else {
        p.vx = 0;
        p.vy = 0;
      }
      p.x = e.clientX;
      p.y = e.clientY;
      p.t = now;
    };
    const onLeave = () => {
      pointerActiveRef.current = false;
    };
    const onDown = (e) => {
      lastActivityRef.current = performance.now();
      if (e.button !== 0) return;
      clickRef.current = { x: e.clientX, y: e.clientY, t: performance.now() };
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      document.documentElement.removeEventListener("pointerleave", onLeave);
    };
  }, [enabled, demoted]);

  if (!enabled || demoted) return fallback;

  return (
    <div ref={containerRef} style={{ width: "100%", height: "100%", ...style }}>
      <Suspense fallback={fallback}>
        <HexCanvas {...props} sizeRef={sizeRef} pointerActiveRef={pointerActiveRef} pointerPxRef={pointerPxRef} lastActivityRef={lastActivityRef} clickRef={clickRef} />
      </Suspense>
    </div>
  );
}
