import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { PATHS, OUTER_T, INNER_T } from "./HexPattern";
import { buildMotifFacets } from "../utils/motifShape";

const RING_OF = (i) => (i < 24 ? "inner" : i < 48 ? "outer" : "border");
const RING_Z = { inner: 0.09, outer: 0.02, border: -0.06 };
const DEPTH = 0.16; // épaisseur du caisson — donne du volume aux facettes

// Un caisson complet (avant + arrière + 4 parois, une par arête du
// quadrilatère) en une seule géométrie à couleurs par sommet — un seul mesh
// par facette (au lieu de 3), pour un coût de construction/rendu minimal.
// `shades` = 4 teintes clair→foncé : [face avant, paroi 1, paroi 2, face arrière].
function buildFacetGeometry(shape, depth, shades) {
  const [front, side1, side2, back] = shades;
  const pts = shape.extractPoints(1).shape;
  const triangles = THREE.ShapeUtils.triangulateShape(pts, []);
  const positions = [];
  const colors = [];

  const pushTri = (i0, i1, i2, z, color, flip) => {
    const order = flip ? [i2, i1, i0] : [i0, i1, i2];
    order.forEach((idx) => {
      const p = pts[idx];
      positions.push(p.x, p.y, z);
      colors.push(color.r, color.g, color.b);
    });
  };

  triangles.forEach(([i0, i1, i2]) => {
    pushTri(i0, i1, i2, depth / 2, front, false);
    pushTri(i0, i1, i2, -depth / 2, back, true);
  });

  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p0 = pts[i];
    const p1 = pts[(i + 1) % n];
    const edgeColor = i % 2 === 0 ? side1 : side2;
    const quad = [
      [p0.x, p0.y, -depth / 2], [p1.x, p1.y, -depth / 2], [p1.x, p1.y, depth / 2],
      [p0.x, p0.y, -depth / 2], [p1.x, p1.y, depth / 2], [p0.x, p0.y, depth / 2],
    ];
    quad.forEach(([x, y, z]) => {
      positions.push(x, y, z);
      colors.push(edgeColor.r, edgeColor.g, edgeColor.b);
    });
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geom.computeVertexNormals();
  return geom;
}

const HOVER_RADIUS = 0.9; // rayon (unités monde) autour du curseur qui active une facette
const ROLL_GAIN = 0.55; // vitesse souris → vitesse angulaire
const MAX_ANG_VEL = 13; // rad/s — plafond (~1.9 tour/s) pour qu'un geste très rapide reste lisible
const MIN_MOUSE_SPEED = 0.05; // en dessous, la souris est considérée immobile — on ne pousse plus
const DECEL = 8; // rad/s² — décélération de référence, fixe la distance de roue libre
const MAX_SETTLE = 2.2; // s — durée max de la roue libre (borne le cas "à peine effleuré")
const STALE_MS = 90; // ms sans événement pointeur → curseur considéré à l'arrêt
const STOP_VEL = 0.001; // vitesse résiduelle considérée comme l'arrêt
const TWO_PI = Math.PI * 2;

// Une facette : un caisson qui "roule" sur son grand axe au passage du
// curseur — la vitesse de rotation suit celle de la souris (projetée sur
// l'axe de la pièce, comme si le curseur la faisait rouler).
//
// Dès que le curseur cesse de pousser, la pièce part en roue libre avec une
// décélération CONSTANTE, calculée une seule fois pour qu'elle s'immobilise
// pile sur un tour complet (même face/teinte) dans le sens où elle allait.
// La vitesse décroît donc de façon monotone jusqu'à zéro : pas de reprise
// ni d'à-coup en fin de course.
function Facet({ shape, centroid, angle, ring, shades, index, impulseRef, pointerActiveRef, mouseWorldRef, mouseVelRef }) {
  const spinRef = useRef();
  const spinAngle = useRef(0);
  const angVel = useRef(0);
  const coasting = useRef(false);
  const coastDir = useRef(1);
  const coastDecel = useRef(0);
  const coastTarget = useRef(0);
  const geometry = useMemo(() => buildFacetGeometry(shape, DEPTH, shades), [shape, shades]);

  useFrame((state, delta) => {
    // Impulsion venue de la boucle d'animations automatiques : on réinjecte
    // une vitesse angulaire, puis la suite (roulis, décélération constante,
    // arrêt sur la face de départ) est exactement celle du survol souris.
    const impulse = impulseRef.current[index];
    if (impulse !== 0) {
      impulseRef.current[index] = 0;
      angVel.current = impulse;
      coasting.current = false;
    }

    const mw = mouseWorldRef.current;
    const { x: vx, y: vy } = mouseVelRef.current;
    const pushing =
      pointerActiveRef.current &&
      Math.hypot(mw.x - centroid[0], mw.y - centroid[1]) < HOVER_RADIUS &&
      Math.hypot(vx, vy) > MIN_MOUSE_SPEED;

    if (pushing) {
      // Prise en main directe : un flick rapide ne survole une pièce que
      // pendant 1-2 frames, trop court pour un lissage progressif.
      const perpX = -Math.sin(angle);
      const perpY = Math.cos(angle);
      const roll = (vx * perpX + vy * perpY) * ROLL_GAIN;
      angVel.current = Math.max(-MAX_ANG_VEL, Math.min(MAX_ANG_VEL, roll));
      coasting.current = false;
    } else if (!coasting.current && Math.abs(angVel.current) > STOP_VEL) {
      // Le curseur vient de lâcher la pièce : on planifie la roue libre.
      const dir = Math.sign(angVel.current);
      const v0 = Math.abs(angVel.current);
      // Où elle s'arrêterait d'elle-même à la décélération de référence…
      const naturalStop = spinAngle.current + (dir * v0 * v0) / (2 * DECEL);
      // …arrondi au tour complet le plus proche, jamais en deçà du prochain
      // tour dans le sens en cours (on ne revient jamais en arrière).
      const nearest = Math.round(naturalStop / TWO_PI) * TWO_PI;
      const nextAhead =
        dir > 0
          ? Math.ceil(spinAngle.current / TWO_PI + 1e-6) * TWO_PI
          : Math.floor(spinAngle.current / TWO_PI - 1e-6) * TWO_PI;
      const target = dir > 0 ? Math.max(nearest, nextAhead) : Math.min(nearest, nextAhead);
      const d = Math.abs(target - spinAngle.current);
      // Vitesse de départ de la roue libre : celle qu'avait la pièce, avec
      // un plancher pour qu'une pièce à peine effleurée finisse son tour en
      // un temps borné plutôt que de ramper indéfiniment.
      const v = Math.max(v0, (2 * d) / MAX_SETTLE);
      angVel.current = dir * v;
      coastDir.current = dir;
      coastDecel.current = (v * v) / (2 * d); // s'annule pile sur la cible
      coastTarget.current = target;
      coasting.current = true;
    }

    if (coasting.current) {
      const dir = coastDir.current;
      angVel.current -= dir * coastDecel.current * delta;
      if (angVel.current * dir <= 0) {
        // Vitesse épuisée → calage exact sur la cible.
        spinAngle.current = coastTarget.current;
        angVel.current = 0;
        coasting.current = false;
      } else {
        spinAngle.current += angVel.current * delta;
        if ((spinAngle.current - coastTarget.current) * dir >= 0) {
          spinAngle.current = coastTarget.current;
          angVel.current = 0;
          coasting.current = false;
        }
      }
    } else if (pushing) {
      spinAngle.current += angVel.current * delta;
    }

    if (spinRef.current) spinRef.current.rotation.x = spinAngle.current;
  });

  return (
    <group position={[centroid[0], centroid[1], RING_Z[ring]]} rotation={[0, 0, angle]}>
      <mesh ref={spinRef} geometry={geometry}>
        <meshBasicMaterial vertexColors side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

const SPACING = 0.1; // écarte chaque pièce du centre du motif plutôt que de la rétrécir

// Teinte au repos (face avant), reprise du motif d'origine à deux bleus :
// le plus foncé pour l'étoile centrale à 6 branches (groupes "inner" +
// "outer", jusqu'à ~2/3 du rayon), un peu moins foncé pour l'anneau
// extérieur ("border"). Exprimé en position sur le dégradé fond → accent.
const REST_SHADE = { inner: 1, outer: 1, border: 0.6 };

// Les 3 autres faces, en proportion de la teinte de repos de leur groupe :
// en roulant, la pièce passe du foncé (repos) au plus clair puis y revient.
const FACE_FACTORS = [1, 0.45, 0.7, 0.25]; // [avant, paroi 1, paroi 2, arrière]

// ── Animations automatiques (souris inactive) ────────────────────────────
const IDLE_DELAY = 6; // s sans mouvement souris avant de lancer la boucle
const IDLE_IMPULSE = 5.5; // rad/s — impulsion type, dans l'esprit d'un geste posé
const SETTLE_PAD = 2.4; // s — laisse la dernière pièce finir sa course avant le motif suivant
const IDLE_SEQUENCE = ["vague", "etincelle", "floraison", "implosion"];

// Chaque motif planifie, pour chaque facette, l'instant (en s, relatif au
// début du motif) où elle reçoit son impulsion, et son sens de rotation.
// Rien d'autre : le mouvement lui-même reste celui du survol souris.
function planIdlePattern(kind, metrics, cycle) {
  const plan = new Array(metrics.length);

  if (kind === "vague") {
    // Balayage directionnel, dont la direction pivote de 60° à chaque cycle.
    const a = (cycle * Math.PI) / 3;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    for (let i = 0; i < metrics.length; i++) {
      const m = metrics[i];
      const s = (m.x * ca + m.y * sa) / (2 * m.maxR) + 0.5; // 0 → 1 le long de l'axe
      plan[i] = { at: s * 1.9, vel: IDLE_IMPULSE };
    }
  } else if (kind === "etincelle") {
    // Scintillement : pièces tirées au hasard, sens et vigueur variables,
    // une partie reste au repos pour que ça ne sature pas.
    for (let i = 0; i < metrics.length; i++) {
      plan[i] =
        Math.random() < 0.35
          ? null
          : {
              at: Math.random() * 2.6,
              vel: (Math.random() < 0.5 ? -1 : 1) * (3.5 + Math.random() * 3.5),
            };
    }
  } else {
    // Floraison : du centre vers l'extérieur. Implosion : l'inverse, en
    // tournant dans l'autre sens.
    const outward = kind === "floraison";
    for (let i = 0; i < metrics.length; i++) {
      const r = metrics[i].rNorm;
      plan[i] = { at: (outward ? r : 1 - r) * 1.7, vel: outward ? IDLE_IMPULSE : -IDLE_IMPULSE };
    }
  }

  return plan;
}

// Motif figé dans l'ensemble (pas de rotation/parallax global) — seule
// l'intériorité vit : chaque facette roule sur son grand axe au passage du
// curseur. Au repos, le motif retrouve ses deux bleus d'origine (étoile
// centrale foncée, extérieur un peu moins foncé) ; les 3 autres faces de
// chaque caisson sont des déclinaisons plus claires de cette teinte.
function MotifField({ color, bgColor, pointerActiveRef, pointerPxRef, lastActivityRef }) {
  const facets = useMemo(() => buildMotifFacets(PATHS, OUTER_T, INNER_T, { spacing: SPACING }), []);
  const ringShades = useMemo(() => {
    // Mélange en espace sRGB (et non linéaire) : un lerp linéaire délave
    // les teintes intermédiaires et les fait virer au gris.
    const bg = new THREE.Color(bgColor).getRGB({}, THREE.SRGBColorSpace);
    const accent = new THREE.Color(color).getRGB({}, THREE.SRGBColorSpace);
    const mix = (t) =>
      new THREE.Color().setRGB(
        bg.r + (accent.r - bg.r) * t,
        bg.g + (accent.g - bg.g) * t,
        bg.b + (accent.b - bg.b) * t,
        THREE.SRGBColorSpace
      );
    return Object.fromEntries(
      Object.entries(REST_SHADE).map(([ring, rest]) => [
        ring,
        FACE_FACTORS.map((f) => mix(rest * f)),
      ])
    );
  }, [color, bgColor]);

  // Position et vitesse de la souris dans le plan du motif — calculées une
  // seule fois par frame ici, puis lues (pas suivies) par chaque facette.
  const mouseWorldRef = useRef({ x: 0, y: 0 });
  const mouseVelRef = useRef({ x: 0, y: 0 });

  // Position/rang radial de chaque pièce — sert aux motifs automatiques.
  const metrics = useMemo(() => {
    const raw = facets.map(({ centroid }) => ({
      x: centroid[0],
      y: centroid[1],
      r: Math.hypot(centroid[0], centroid[1]),
    }));
    const maxR = Math.max(...raw.map((m) => m.r), 1e-6);
    return raw.map((m) => ({ ...m, maxR, rNorm: m.r / maxR }));
  }, [facets]);

  // Bus d'impulsions : le chef d'orchestre y dépose une vitesse angulaire,
  // chaque facette la consomme dans sa propre boucle.
  const impulseRef = useRef(new Float32Array(facets.length));
  const idleState = useRef({ step: 0, cycle: 0, t: 0, plan: null, fired: null, duration: 0 });
  const mountedAt = useRef(performance.now());

  useFrame((state, delta) => {
    const { pointer, viewport, size } = state;
    mouseWorldRef.current = {
      x: pointer.x * viewport.width * 0.5,
      y: pointer.y * viewport.height * 0.5,
    };

    // La vitesse vient des horodatages réels des événements pointeur
    // (px/s), convertie ici en unités monde. Au-delà de STALE_MS sans
    // nouvel événement, le curseur est considéré à l'arrêt — sinon la
    // dernière vitesse resterait figée et continuerait de pousser.
    const p = pointerPxRef.current;
    const stale = !p.t || performance.now() - p.t > STALE_MS;
    if (stale || !size.width || !size.height) {
      mouseVelRef.current.x = 0;
      mouseVelRef.current.y = 0;
    } else {
      mouseVelRef.current.x = p.vx * (viewport.width / size.width);
      mouseVelRef.current.y = -p.vy * (viewport.height / size.height);
    }

    // ── Boucle d'animations automatiques ──
    // Au-delà de IDLE_DELAY sans mouvement souris, on enchaîne les motifs en
    // boucle ; le moindre mouvement reprend la main immédiatement (les pièces
    // déjà lancées finissent simplement leur course, sans à-coup).
    const st = idleState.current;
    const lastMove = lastActivityRef.current || mountedAt.current;
    if (performance.now() - lastMove < IDLE_DELAY * 1000) {
      st.plan = null;
      st.t = 0;
      return;
    }

    if (!st.plan) {
      const kind = IDLE_SEQUENCE[st.step % IDLE_SEQUENCE.length];
      st.plan = planIdlePattern(kind, metrics, st.cycle);
      st.fired = new Uint8Array(metrics.length);
      st.duration = st.plan.reduce((mx, e) => (e ? Math.max(mx, e.at) : mx), 0) + SETTLE_PAD;
      st.t = 0;
    }

    st.t += delta;
    for (let i = 0; i < st.plan.length; i++) {
      const e = st.plan[i];
      if (e && !st.fired[i] && st.t >= e.at) {
        st.fired[i] = 1;
        impulseRef.current[i] = e.vel;
      }
    }

    if (st.t >= st.duration) {
      st.plan = null;
      st.step += 1;
      if (st.step % IDLE_SEQUENCE.length === 0) st.cycle += 1;
    }
  });

  return (
    <group>
      {facets.map(({ shape, centroid, angle }, i) => {
        const ring = RING_OF(i);
        return (
          <Facet
            key={i}
            shape={shape}
            centroid={centroid}
            angle={angle}
            ring={ring}
            shades={ringShades[ring]}
            index={i}
            impulseRef={impulseRef}
            pointerActiveRef={pointerActiveRef}
            mouseWorldRef={mouseWorldRef}
            mouseVelRef={mouseVelRef}
          />
        );
      })}
    </group>
  );
}

// Applique les redimensionnements ultérieurs à la création du Canvas.
// Lit `sizeRef` à chaque frame (pas de props/state) pour ne jamais redéclencher
// le Suspense/lazy parent pendant une transition CSS width/height animée.
function ForceSize({ sizeRef }) {
  const { gl, camera } = useThree();
  const last = useRef({ width: 0, height: 0 });

  useFrame(() => {
    const { width, height } = sizeRef.current;
    if (!width || !height) return;
    if (width === last.current.width && height === last.current.height) return;
    last.current = { width, height };
    gl.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  });

  return null;
}

// Rapport largeur-dispo/hauteur calibré lors du réglage initial (1440×900,
// colonne centrale = 52vw) — sert de référence pour juger si un écran est
// plutôt contraint en largeur ou en hauteur.
const REFERENCE_COLUMN_ASPECT = (1440 * 0.52) / 900;

// Rapproche/éloigne la caméra selon la taille RÉELLE du canvas (largeur ET
// hauteur), pas seulement la hauteur : sur un écran étroit, la colonne
// centrale du honeycomb rétrécit à cause de sa contrainte en vw — sans ça,
// le motif resterait à taille "hauteur" constante et deviendrait trop gros
// par rapport aux cartes qui l'entourent.
function AdaptiveCamera({ sizeRef, baseDistance, columnWidthFraction }) {
  const { camera } = useThree();

  useFrame(() => {
    const { width, height } = sizeRef.current;
    if (!width || !height) return;
    const availableWidth = width * columnWidthFraction;
    const constrainedHeight = Math.min(height, availableWidth / REFERENCE_COLUMN_ASPECT);
    const distance = baseDistance * (height / constrainedHeight);
    if (Math.abs(camera.position.z - distance) > 0.01) {
      camera.position.z = distance;
      camera.updateProjectionMatrix();
    }
  });

  return null;
}

export default function HexCanvas({
  color = "#1A4B5C",
  bgColor = "#FAFAF8",
  cameraDistance = 7.5,
  columnWidthFraction,
  sizeRef,
  pointerActiveRef = { current: false },
  pointerPxRef = { current: { x: 0, y: 0, vx: 0, vy: 0, t: 0 } },
  lastActivityRef = { current: 0 },
}) {
  const initial = sizeRef.current;
  return (
    <Canvas
      dpr={[1, 1.5]}
      gl={{ alpha: true, antialias: true }}
      camera={{ position: [0, 0, cameraDistance], fov: 38 }}
      size={initial.width && initial.height ? initial : undefined}
      style={{ width: "100%", height: "100%" }}
    >
      {columnWidthFraction && (
        <AdaptiveCamera sizeRef={sizeRef} baseDistance={cameraDistance} columnWidthFraction={columnWidthFraction} />
      )}
      <MotifField color={color} bgColor={bgColor} pointerActiveRef={pointerActiveRef} pointerPxRef={pointerPxRef} lastActivityRef={lastActivityRef} />
      <ForceSize sizeRef={sizeRef} />
    </Canvas>
  );
}
