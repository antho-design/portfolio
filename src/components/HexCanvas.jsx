import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { PATHS, OUTER_T, INNER_T } from "./HexPattern";
import { buildMotifFacets } from "../utils/motifShape";
import { ENTER_WAVE_S, EXIT_WAVE_S, REVEAL_PEAK_S, REVEAL_TURN_S, REVEAL_WAVE_S } from "../utils/projectTransition";

const RINGS = ["inner", "outer", "border"];
const RING_INDEX_OF = (i) => (i < 24 ? 0 : i < 48 ? 1 : 2);
const RING_Z = { inner: 0.09, outer: 0.02, border: -0.06 };
const DEPTH = 0.16; // épaisseur du caisson — donne du volume aux facettes
const SPACING = 0.1; // écarte chaque pièce du centre du motif plutôt que de la rétrécir

const TWO_PI = Math.PI * 2;
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smoothstep = (a, b, v) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// Un caisson complet (avant + arrière + 4 parois, une par arête du
// quadrilatère) en une seule géométrie. Chaque sommet porte l'indice de sa
// face (0 avant, 1 paroi 1, 2 paroi 2, 3 arrière) : la teinte est résolue
// dans le shader, à partir de la palette de l'anneau (voir createRingMaterial).
function buildFacetGeometry(shape, depth) {
  const pts = shape.extractPoints(1).shape;
  const triangles = THREE.ShapeUtils.triangulateShape(pts, []);
  const positions = [];
  const faces = [];

  const pushTri = (i0, i1, i2, z, face, flip) => {
    const order = flip ? [i2, i1, i0] : [i0, i1, i2];
    order.forEach((idx) => {
      const p = pts[idx];
      positions.push(p.x, p.y, z);
      faces.push(face);
    });
  };

  triangles.forEach(([i0, i1, i2]) => {
    pushTri(i0, i1, i2, depth / 2, 0, false);
    pushTri(i0, i1, i2, -depth / 2, 3, true);
  });

  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p0 = pts[i];
    const p1 = pts[(i + 1) % n];
    const face = i % 2 === 0 ? 1 : 2;
    const quad = [
      [p0.x, p0.y, -depth / 2], [p1.x, p1.y, -depth / 2], [p1.x, p1.y, depth / 2],
      [p0.x, p0.y, -depth / 2], [p1.x, p1.y, depth / 2], [p0.x, p0.y, depth / 2],
    ];
    quad.forEach(([x, y, z]) => {
      positions.push(x, y, z);
      faces.push(face);
    });
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute("aFace", new THREE.Float32BufferAttribute(faces, 1));
  return geom;
}

// Une palette par anneau : 4 teintes sRGB "avant" et "après" un changement
// de thème, mélangées par instance (`aMix`). Le mélange se fait en sRGB,
// comme les teintes elles-mêmes (un lerp linéaire délave les intermédiaires),
// puis on repasse en linéaire pour garder le rendu de MeshBasicMaterial
// (tone mapping + conversion de sortie de r3f).
//
// Deux réglages par instance en plus :
// - `aFlat` : 1 = une seule teinte pour toute la pièce, commune à tous les
//   anneaux (`uCopy*`) — les copies autour du motif central, plus calmes ;
// - `aHide` : fondu vers la transparence — pièces "effacées" sous une
//   étiquette ou pendant la transition vers un projet, où le canvas passe
//   par-dessus la page projet (un fondu vers la couleur du fond la masquerait).
//
// `uSolidMode` : pièces pleines, couleur EXACTE du fond de page (sans tone
// mapping) — celles qui recouvrent une page projet au départ d'une transition.
function createRingMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    transparent: true,
    uniforms: {
      uFrom: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) },
      uTo: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) },
      uCopyFrom: { value: new THREE.Vector3() },
      uCopyTo: { value: new THREE.Vector3() },
      uSolid: { value: new THREE.Vector3() },
      uSolidMode: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute float aFace;
      attribute float aMix;
      attribute float aFlat;
      attribute float aHide;
      uniform vec3 uFrom[4];
      uniform vec3 uTo[4];
      uniform vec3 uCopyFrom;
      uniform vec3 uCopyTo;
      varying vec3 vColor;
      varying float vHide;
      void main() {
        int f = int(aFace + 0.5);
        vec3 c = aFlat > 0.5 ? mix(uCopyFrom, uCopyTo, aMix) : mix(uFrom[f], uTo[f], aMix);
        vColor = mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
        vHide = aHide;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSolid;
      uniform float uSolidMode;
      varying vec3 vColor;
      varying float vHide;
      void main() {
        if (vHide > 0.998) discard;
        if (uSolidMode > 0.5) {
          gl_FragColor = vec4(uSolid, 1.0 - vHide);
          return;
        }
        gl_FragColor = vec4(vColor, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.a = 1.0 - vHide;
      }
    `,
  });
}

// Voile de la transition vers un projet, dessiné dans le canvas (plein écran,
// hors caméra) : couleur exacte du fond de page — pas de tone mapping —, sauf
// hors d'un disque centré sur le point de clic, dont le bord (adouci) se
// referme pendant l'onde inversée.
function createVeilMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uBg: { value: new THREE.Vector3() },
      uOrigin: { value: new THREE.Vector2() }, // px CSS, repère haut-gauche du canvas
      uRadius: { value: 1e6 },
      uFeather: { value: 48 },
      uDpr: { value: 1 },
      uBufferHeight: { value: 1 },
    },
    vertexShader: /* glsl */ `
      void main() {
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uBg;
      uniform vec2 uOrigin;
      uniform float uRadius;
      uniform float uFeather;
      uniform float uDpr;
      uniform float uBufferHeight;
      void main() {
        vec2 p = vec2(gl_FragCoord.x, uBufferHeight - gl_FragCoord.y) / uDpr;
        float d = distance(p, uOrigin);
        gl_FragColor = vec4(uBg, 1.0 - smoothstep(uRadius - uFeather, uRadius, d));
      }
    `,
  });
}

// Pendant l'onde inversée, les pièces ne se dessinent plus : elles PERCENT le
// voile (couleur et alpha de destination multipliés par 1 − alpha de la pièce)
// et laissent voir la page projet à travers leur silhouette.
function applyHoleBlending(material) {
  material.blending = THREE.CustomBlending;
  material.blendEquation = THREE.AddEquation;
  material.blendEquationAlpha = THREE.AddEquation;
  material.blendSrc = THREE.ZeroFactor;
  material.blendDst = THREE.OneMinusSrcAlphaFactor;
  material.blendSrcAlpha = THREE.ZeroFactor;
  material.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
}

const HOVER_RADIUS = 0.9; // rayon (unités monde) autour du curseur qui active une facette
const ROLL_GAIN = 0.55; // vitesse souris → vitesse angulaire
const MAX_ANG_VEL = 13; // rad/s — plafond (~1.9 tour/s) pour qu'un geste très rapide reste lisible
const MIN_MOUSE_SPEED = 0.05; // en dessous, la souris est considérée immobile — on ne pousse plus
const DECEL = 8; // rad/s² — décélération de référence, fixe la distance de roue libre
const MAX_SETTLE = 2.2; // s — durée max de la roue libre (borne le cas "à peine effleuré")
const STALE_MS = 90; // ms sans événement pointeur → curseur considéré à l'arrêt
const STOP_VEL = 0.001; // vitesse résiduelle considérée comme l'arrêt

// Changement de thème : une pièce passe à ses nouvelles teintes PENDANT le
// tour complet qu'elle fait (onde déclenchée par le clic sur le switch).
// Si aucun tour ne vient la chercher, fondu simple après ce délai — assez
// long pour que l'onde ait atteint les copies les plus éloignées.
const THEME_FALLBACK_MS = 6000;
const THEME_FADE_MS = 450;

// Largeur (unités monde) du motif au repos, écartement compris — bord à bord
// des pièces les plus extérieures. Sert à caler le motif sur une cellule du
// honeycomb (voir AnchorCamera) et à paver les copies.
function motifWidth(facets) {
  let minX = Infinity;
  let maxX = -Infinity;
  facets.forEach(({ shape, centroid, angle }) => {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    shape.extractPoints(1).shape.forEach(({ x, y }) => {
      const wx = centroid[0] + x * cos - y * sin;
      minX = Math.min(minX, wx);
      maxX = Math.max(maxX, wx);
    });
  });
  return maxX - minX;
}

// Demi-dimensions (unités monde) du champ visible dans le plan z=0, lues sur
// la caméra COURANTE — `state.viewport` de r3f n'est recalculé qu'au resize,
// pas quand AnchorCamera déplace la caméra.
function halfView(camera) {
  const halfH = camera.position.z * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  return { halfW: halfH * camera.aspect, halfH };
}

// Point écran (px) → plan du motif (unités monde).
function screenToWorld(x, y, rect, camera) {
  const { halfW, halfH } = halfView(camera);
  const nx = ((x - rect.left) / rect.width) * 2 - 1;
  const ny = -(((y - rect.top) / rect.height) * 2 - 1);
  return [camera.position.x + nx * halfW, camera.position.y + ny * halfH];
}

// Teinte au repos (face avant), reprise du motif d'origine à deux bleus :
// le plus foncé pour l'étoile centrale à 6 branches (groupes "inner" +
// "outer", jusqu'à ~2/3 du rayon), un peu moins foncé pour l'anneau
// extérieur ("border"). Exprimé en position sur le dégradé fond → accent.
const REST_SHADE = { inner: 1, outer: 1, border: 0.6 };

// Teinte unique des copies autour du motif central (même échelle) : toutes
// leurs pièces, étoile comme bordure, sur toutes les faces.
const COPY_SHADE = 0.6;

// Les 3 autres faces, en proportion de la teinte de repos de leur groupe :
// en roulant, la pièce passe du foncé (repos) au plus clair puis y revient.
const FACE_FACTORS = [1, 0.45, 0.7, 0.25]; // [avant, paroi 1, paroi 2, arrière]

// ── Rotation d'un anneau à plat ("Rubik's") ──────────────────────────────
// Chaque anneau (24 pièces, 48 pour la bordure) retombe exactement sur
// lui-même après 1/6 de tour autour de son propre centre. Les anneaux
// s'imbriquent (les branches de l'étoile s'enfoncent dans l'anneau voisin) :
// celui qui tourne avance d'abord devant les autres, pivote, puis revient.
const TWIST_STEP = Math.PI / 3;
const TWIST_DURATION = 1.15; // s — sortie + rotation + retour
const TWIST_LIFT = RINGS.map((ring) => {
  const othersFront = Math.max(...RINGS.filter((r) => r !== ring).map((r) => RING_Z[r])) + DEPTH / 2;
  return othersFront + 0.04 - (RING_Z[ring] - DEPTH / 2);
});

// ── Onde de choc (clic n'importe où sur la page) ─────────────────────────
const WAVE_SPEED = 9; // unités monde/s — un motif fait ~5 unités de large
const WAVE_IMPULSE_NEAR = 8; // rad/s — pièces touchées en premier
const WAVE_IMPULSE_FAR = 4.5; // rad/s — l'onde s'amortit en s'éloignant
const THEME_WAVE_WINDOW_MS = 700; // un changement de thème réutilise l'onde du clic qui l'a déclenché

// ── Hex d'étiquette ──────────────────────────────────────────────────────
// Au survol d'une carte projet, ses infos s'affichent dans l'hex voisin :
// les pièces de la copie qui s'y trouve font un demi-tour en se fondant
// dans le fond de page, et restent invisibles tant que la carte est
// survolée — le texte passe devant un fond vide plutôt que "sous" les rayures.
const FLIP_SPEED = 14; // unités monde/s — cascade rapide depuis la carte
const FLIP_IMPULSE = 9; // rad/s — assez vif pour un demi-tour en ~0,7 s

// ── Transition vers un projet (minutage dans utils/projectTransition) ────
// Sortie : au clic sur une carte, toutes les pièces font un demi-tour en
// s'effaçant, en onde depuis la carte. Pause : le canvas passe au-dessus de
// la page et pose un voile couleur de fond. Révélation : onde inversée (des
// bords vers le point de clic) où chaque pièce fait un tour complet et perce
// le voile en passant — la page projet apparaît à travers sa silhouette —,
// puis le voile se referme sur le point de clic juste derrière le front.
const EXIT_IMPULSE = 7; // rad/s — demi-tour posé (~0,4 s avant effacement complet)
const REVEAL_IMPULSE = (4 * Math.PI) / REVEAL_TURN_S; // tour complet en REVEAL_TURN_S
const VEIL_FEATHER = 48; // px — bord adouci du voile

// ── Animations automatiques (souris inactive) ────────────────────────────
const IDLE_DELAY = 6; // s sans mouvement souris avant de lancer la boucle
const IDLE_IMPULSE = 5.5; // rad/s — impulsion type, dans l'esprit d'un geste posé
const SETTLE_PAD = 2.4; // s — laisse la dernière pièce finir sa course avant le motif suivant
const IDLE_SEQUENCE = ["radar", "engrenage", "rubik", "vague", "etincelle", "floraison", "implosion"];

// ── Pavage ───────────────────────────────────────────────────────────────
// Le motif central est calé sur la cellule centrale du honeycomb ; les
// copies suivent la même trame que les cellules (mesurée sur le DOM), et
// débordent d'une cellule autour du canvas pour ne jamais laisser de bord vide.
const CENTER_SLOT = 3; // cellule vide au centre (voir SLOT_CONFIG de HoneycombGrid)
const RIGHT_SLOT = 4; // voisine de droite → pas horizontal de la trame
const UP_RIGHT_SLOT = 1; // voisine en haut à droite → pas oblique
const ANCHORED_FOV = 12; // champ serré : les copies en bord d'écran restent vues quasi de face

const centerOf = (r) => [r.left + r.width / 2, r.top + r.height / 2];

// Cellule "virtuelle" quand la grille n'est pas affichée (transition lancée
// depuis une page projet) : mêmes formules que hexVars dans HoneycombGrid,
// grille centrée dans la fenêtre comme sur l'accueil — le pavage tombe donc
// là où il sera une fois l'accueil monté.
function virtualCellRect(slot) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const widthVw = vw < 1024 ? 68 : 52; // tablette : honeycomb élargi
  const hw = Math.min(((widthVw / 100) * vw - 36) / 3, (vh - 60) / 2.8861);
  const hh = hw * 1.1547;
  const pitchX = hw + 10;
  const pitchY = hh - hw * 0.289 + 6;
  const [dx, dy] = slot === RIGHT_SLOT ? [pitchX, 0] : slot === UP_RIGHT_SLOT ? [pitchX / 2, -pitchY] : [0, 0];
  const cx = vw / 2 + dx;
  const cy = vh / 2 + dy;
  return { left: cx - hw / 2, top: cy - hh / 2, width: hw, height: hh, right: cx + hw / 2, bottom: cy + hh / 2 };
}

function cellRect(cells, slot) {
  const rect = cells?.[slot]?.getBoundingClientRect();
  return rect?.width ? rect : virtualCellRect(slot);
}

// Positions (unités monde, relatives au motif central) des copies qui
// couvrent le canvas, triées de la plus proche à la plus éloignée — la
// copie 0 est toujours le motif central.
function layoutCopies(cells, canvasRect, worldWidth) {
  const center = cellRect(cells, CENTER_SLOT);
  const right = cellRect(cells, RIGHT_SLOT);
  const upRight = cellRect(cells, UP_RIGHT_SLOT);

  const wpp = worldWidth / center.width;
  const [cx, cy] = centerOf(center);
  const toWorld = ([x, y]) => [(x - cx) * wpp, -(y - cy) * wpp];
  const u = toWorld(centerOf(right));
  const v = toWorld(centerOf(upRight));
  if (Math.abs(u[0]) < 1e-6 || Math.abs(v[1]) < 1e-6) return null;
  const minX = (canvasRect.left - cx) * wpp - worldWidth;
  const maxX = (canvasRect.right - cx) * wpp + worldWidth;
  const minY = -(canvasRect.bottom - cy) * wpp - worldWidth;
  const maxY = -(canvasRect.top - cy) * wpp + worldWidth;

  const key = [...u, ...v, minX, maxX, minY, maxY].map((n) => n.toFixed(3)).join(",");
  const points = [];
  const jMax = Math.ceil(Math.max(Math.abs(minY), Math.abs(maxY)) / Math.abs(v[1])) + 1;
  for (let j = -jMax; j <= jMax; j++) {
    // Chaque rangée est décalée de j·v ; on résout i sur la largeur du canvas.
    const baseX = j * v[0];
    const baseY = j * v[1];
    const iMin = Math.ceil((minX - baseX) / u[0]) - 1;
    const iMax = Math.floor((maxX - baseX) / u[0]) + 1;
    for (let i = iMin; i <= iMax; i++) {
      const x = baseX + i * u[0];
      const y = baseY + i * u[1];
      if (x >= minX && x <= maxX && y >= minY && y <= maxY) points.push([x, y]);
    }
  }
  points.sort((a, b) => Math.hypot(...a) - Math.hypot(...b) || Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0]));
  return { key, points, u };
}

// ── Chorégraphies ────────────────────────────────────────────────────────
// Toutes travaillent sur le champ entier (toutes copies confondues), à partir
// des positions à l'écran de chaque pièce : une vague ou une floraison
// traverse donc tout le hero, pas chaque copie séparément.
//
// Un plan = pour chaque instance (copie × pièce), l'instant où elle reçoit
// son impulsion et sa vitesse (0 = reste au repos), plus d'éventuelles
// rotations d'anneaux (`twists`).
function planIdlePattern(kind, sim, cycle) {
  const { total, facetCount, wx, wy, copyR, motifR } = sim;
  const at = new Float32Array(total);
  const vel = new Float32Array(total);
  const twists = [];
  let maxR = motifR;
  for (let k = 0; k < total; k++) maxR = Math.max(maxR, Math.hypot(wx[k], wy[k]));
  // Les motifs "qui traversent" s'étirent avec la taille du champ, sans
  // devenir interminables sur un grand écran.
  const spread = Math.min(3.2, Math.max(1, Math.sqrt(maxR / motifR)));
  const alt = cycle % 2 === 0 ? 1 : -1; // les motifs orientés changent de sens à chaque cycle

  for (let k = 0; k < total; k++) {
    const f = k % facetCount;
    const c = (k - f) / facetCount;
    const ring = RING_INDEX_OF(f);
    const r = Math.hypot(wx[k], wy[k]);

    if (kind === "vague") {
      // Balayage directionnel, dont la direction pivote de 60° à chaque cycle.
      const a = (cycle * Math.PI) / 3;
      const s = (wx[k] * Math.cos(a) + wy[k] * Math.sin(a)) / (2 * maxR) + 0.5; // 0 → 1 le long de l'axe
      at[k] = s * 1.9 * spread;
      vel[k] = IDLE_IMPULSE;
    } else if (kind === "etincelle") {
      // Scintillement : pièces tirées au hasard, sens et vigueur variables,
      // une partie reste au repos pour que ça ne sature pas.
      if (Math.random() >= 0.35) {
        at[k] = Math.random() * 2.6;
        vel[k] = (Math.random() < 0.5 ? -1 : 1) * (3.5 + Math.random() * 3.5);
      }
    } else if (kind === "radar") {
      // Aiguille qui balaie le champ depuis midi (sens horaire, puis
      // antihoraire au cycle suivant) ; les pièces éloignées partent un peu
      // après, ce qui courbe le front en spirale.
      const sweep = ((((Math.PI / 2 - Math.atan2(wy[k], wx[k])) * alt) % TWO_PI) + TWO_PI) % TWO_PI;
      at[k] = (sweep / TWO_PI) * 2.4 + (r / motifR) * 0.12;
      vel[k] = alt * IDLE_IMPULSE;
    } else if (kind === "engrenage") {
      // Une branche sur deux dans chaque sens ; les 4 barres d'une branche
      // s'enchaînent à peine pour un "clac" mécanique, qui se propage d'une
      // copie à l'autre depuis le centre.
      const branch = ring < 2 ? Math.floor(f / 4) : Math.floor((f - 48) / 4);
      at[k] = (f % 4) * 0.05 + copyR[c] * 0.16;
      vel[k] = (branch % 2 === 0 ? 1 : -1) * alt * IDLE_IMPULSE * 1.1;
    } else if (kind === "floraison" || kind === "implosion") {
      // Floraison : du centre vers l'extérieur. Implosion : l'inverse, en
      // tournant dans l'autre sens.
      const outward = kind === "floraison";
      const rn = r / maxR;
      at[k] = (outward ? rn : 1 - rn) * 1.7 * spread;
      vel[k] = outward ? IDLE_IMPULSE : -IDLE_IMPULSE;
    }
  }

  if (kind === "rubik") {
    // Dans chaque copie, les trois anneaux pivotent l'un après l'autre en
    // alternant le sens ; le mouvement gagne les copies depuis le centre.
    for (let c = 0; c < sim.count; c++) {
      for (let ring = 0; ring < RINGS.length; ring++) {
        twists.push({ at: ring * 0.95 + copyR[c] * 0.35, copy: c, ring, delta: (ring % 2 === 0 ? 1 : -1) * alt * TWIST_STEP });
      }
    }
  }

  return { at, vel, twists };
}

// Onde partant d'un point (unités monde) : chaque pièce part quand le front
// l'atteint, en roulant "à l'écart" du point d'impact. Le front démarre sur
// la pièce la plus proche du clic. Par défaut, vitesse de front et impulsion
// amortie de l'onde de choc ; `duration` (s pour traverser tout le champ) et
// `impulse` (constante) servent à la sortie vers un projet.
function planWave(origin, sim, { duration = null, impulse = null } = {}) {
  const { total, wx, wy, axis } = sim;
  const dist = new Float32Array(total);
  let dMin = Infinity;
  let dMax = 0;
  for (let k = 0; k < total; k++) {
    dist[k] = Math.hypot(wx[k] - origin[0], wy[k] - origin[1]);
    dMin = Math.min(dMin, dist[k]);
    dMax = Math.max(dMax, dist[k]);
  }
  const span = Math.max(dMax - dMin, 1e-6);
  const at = new Float32Array(total);
  const vel = new Float32Array(total);
  for (let k = 0; k < total; k++) {
    const d = dist[k] || 1e-6;
    const roll = ((wx[k] - origin[0]) / d) * -Math.sin(axis[k]) + ((wy[k] - origin[1]) / d) * Math.cos(axis[k]);
    const falloff = (dist[k] - dMin) / span;
    at[k] = duration === null ? (dist[k] - dMin) / WAVE_SPEED : falloff * duration;
    vel[k] = (roll < 0 ? -1 : 1) * (impulse ?? WAVE_IMPULSE_NEAR + (WAVE_IMPULSE_FAR - WAVE_IMPULSE_NEAR) * falloff);
  }
  return { at, vel, twists: [] };
}

// Demi-tour de toutes les pièces d'une copie (hex d'étiquette) : même
// principe que l'onde de choc, limité à cette copie et plus vif. Le point
// d'arrivée (face claire ou face avant) dépend de `copyHold`, lu au moment
// où chaque pièce planifie sa roue libre.
function planCopyFlip(origin, sim, copy) {
  const { total, facetCount, wx, wy, axis } = sim;
  const at = new Float32Array(total);
  const vel = new Float32Array(total);
  const start = copy * facetCount;
  const end = Math.min(start + facetCount, total);
  let dMin = Infinity;
  for (let k = start; k < end; k++) dMin = Math.min(dMin, Math.hypot(wx[k] - origin[0], wy[k] - origin[1]));
  for (let k = start; k < end; k++) {
    const d = Math.hypot(wx[k] - origin[0], wy[k] - origin[1]) || 1e-6;
    const roll = ((wx[k] - origin[0]) / d) * -Math.sin(axis[k]) + ((wy[k] - origin[1]) / d) * Math.cos(axis[k]);
    at[k] = (d - dMin) / FLIP_SPEED;
    vel[k] = (roll < 0 ? -1 : 1) * FLIP_IMPULSE;
  }
  return { at, vel, twists: [] };
}

// Positions et axes à l'écran de toutes les pièces (d'ordinaire mis à jour
// dans la boucle des pièces) — utile pour planifier une onde dès la première
// frame, avant que la boucle ne soit passée.
function measurePieces(sim, facets, pivots) {
  for (let c = 0; c < sim.count; c++) {
    for (let f = 0; f < sim.facetCount; f++) {
      const k = c * sim.facetCount + f;
      const ring = RING_INDEX_OF(f);
      const a = sim.ringAngle[c * RINGS.length + ring];
      const [px, py] = pivots[ring];
      const dx = facets[f].centroid[0] - px;
      const dy = facets[f].centroid[1] - py;
      sim.wx[k] = sim.offsets[c * 2] + px + dx * Math.cos(a) - dy * Math.sin(a);
      sim.wy[k] = sim.offsets[c * 2 + 1] + py + dx * Math.sin(a) + dy * Math.cos(a);
      sim.axis[k] = facets[f].angle + a;
    }
  }
}

// Cale toutes les pièces, immobiles, sur leur face arrière (invisibles tant
// que leur copie est "effaçable").
function snapToBack(sim) {
  for (let k = 0; k < sim.total; k++) {
    sim.spin[k] = Math.round((sim.spin[k] - Math.PI) / TWO_PI) * TWO_PI + Math.PI;
    sim.angVel[k] = 0;
    sim.coasting[k] = 0;
    sim.impulse[k] = 0;
  }
}

// Onde "de passage" des transitions : chaque pièce touchée par le front part
// de sa face arrière pour un tour complet — elle apparaît, passe de face et
// s'efface. `inward` : des bords vers le point de clic (révélation), sinon
// du point de clic vers les bords (recouvrement d'une page).
function planPassWave(sim, [ox, oy], pxPerWorld, farthestPx, inward) {
  const at = new Float32Array(sim.total);
  const vel = new Float32Array(sim.total);
  for (let k = 0; k < sim.total; k++) {
    const d = Math.hypot(sim.wx[k] - ox, sim.wy[k] - oy) || 1e-6;
    const u = (d * pxPerWorld) / farthestPx; // 0 au point de clic, 1 au coin le plus éloigné
    if (u > 1.15) continue; // hors écran
    const roll = ((sim.wx[k] - ox) / d) * -Math.sin(sim.axis[k]) + ((sim.wy[k] - oy) / d) * Math.cos(sim.axis[k]);
    const away = roll < 0 ? -1 : 1;
    at[k] = (inward ? 1 - Math.min(u, 1) : Math.min(u, 1)) * REVEAL_WAVE_S;
    vel[k] = (inward ? -away : away) * REVEAL_IMPULSE;
  }
  return { at, vel, twists: [] };
}

// État de simulation de toutes les instances, en tableaux plats : instance
// k = copie × nombre de pièces + pièce.
function createSim(capacity, facetCount) {
  const n = capacity * facetCount;
  const r = capacity * RINGS.length;
  return {
    capacity,
    facetCount,
    count: 1,
    total: facetCount,
    layoutKey: "",
    offsets: new Float32Array(capacity * 2),
    copyR: new Float32Array(capacity), // distance au centre, en largeurs de motif
    copyHold: new Uint8Array(capacity), // 1 = copie retournée et effacée (hex d'étiquette)
    copyHide: new Uint8Array(capacity), // 1 = effacement lié au roulis actif (reste actif jusqu'au retour à plat)
    hideLevel: new Float32Array(n), // effacement atteint pendant la sortie — ne redescend jamais
    holdCopy: -1,
    holeMode: false, // pièces en mode "perce le voile"
    dormantHidden: false, // pièces cachées pendant le sommeil, à faire réapparaître au réveil

    exiting: false, // sortie vers un projet en cours : plus aucune autre interaction
    exitT: 0,
    passMode: false, // ondes "de passage" (recouvrement, révélation) : effacement non monotone
    revealT: 0,
    lastOrigin: null, // point de clic de la dernière transition (px écran)
    holdOrigin: [0, 0],
    u: [1, 0], // pas horizontal de la trame, en unités monde
    motifR: 1,
    // Roulis de chaque pièce.
    spin: new Float32Array(n),
    angVel: new Float32Array(n),
    coasting: new Uint8Array(n),
    coastDir: new Float32Array(n),
    coastDecel: new Float32Array(n),
    coastTarget: new Float32Array(n),
    impulse: new Float32Array(n),
    // Position et axe à l'écran (recalculés à chaque frame) — servent au
    // survol et à la planification des chorégraphies.
    wx: new Float32Array(n),
    wy: new Float32Array(n),
    axis: new Float32Array(n),
    // Bascule de thème.
    fxPending: new Uint8Array(n),
    fxBound: new Uint8Array(n),
    fxFrom: new Float32Array(n),
    fxTo: new Float32Array(n),
    fxProgress: new Float32Array(n),
    fxSince: 0,
    // Rotation à plat de chaque anneau de chaque copie.
    ringAngle: new Float32Array(r),
    ringLift: new Float32Array(r),
    twistActive: new Uint8Array(r),
    twistT: new Float32Array(r),
    twistFrom: new Float32Array(r),
    twistTo: new Float32Array(r),
  };
}

// Champ de motifs : le motif central et ses copies. Chaque pièce roule sur
// son grand axe au passage du curseur, et les anneaux peuvent pivoter à plat.
//
// Rendu : une InstancedMesh par pièce (96), avec une instance par copie —
// 96 draw calls quel que soit le nombre de copies. Toute la physique tourne
// dans une seule boucle sur des tableaux plats (voir createSim).
function MotifField({ facets, worldWidth, cellsRef, labelHoverRef, exitOrigin, exitMode, veiled, revealStart, dormant, color, bgColor, pointerActiveRef, pointerPxRef, lastActivityRef, clickRef }) {
  const facetCount = facets.length;
  const [capacity, setCapacity] = useState(1);

  // Teintes par anneau, en sRGB : [face avant, paroi 1, paroi 2, face arrière],
  // et teinte unique des copies.
  const palette = useMemo(() => {
    const bg = new THREE.Color(bgColor).getRGB({}, THREE.SRGBColorSpace);
    const accent = new THREE.Color(color).getRGB({}, THREE.SRGBColorSpace);
    const mix = (t) => [
      bg.r + (accent.r - bg.r) * t,
      bg.g + (accent.g - bg.g) * t,
      bg.b + (accent.b - bg.b) * t,
    ];
    return {
      rings: RINGS.map((ring) => FACE_FACTORS.map((f) => mix(REST_SHADE[ring] * f))),
      copy: mix(COPY_SHADE),
      bg: [bg.r, bg.g, bg.b],
    };
  }, [color, bgColor]);

  // Centre de rotation de chaque anneau : la moyenne de ses pièces (le
  // centre du motif SVG est décalé de quelques centièmes, et ce décalage
  // suffit à casser la symétrie d'un 1/6 de tour).
  const pivots = useMemo(
    () =>
      RINGS.map((_, ring) => {
        const own = facets.filter((_, i) => RING_INDEX_OF(i) === ring);
        return [0, 1].map((axis) => own.reduce((s, f) => s + f.centroid[axis], 0) / own.length);
      }),
    [facets]
  );

  const materials = useMemo(() => RINGS.map(() => createRingMaterial()), []);
  const baseGeometries = useMemo(() => facets.map(({ shape }) => buildFacetGeometry(shape, DEPTH)), [facets]);
  const geometries = useMemo(() => {
    baseGeometries.forEach((geom) => {
      const mixAttr = new THREE.InstancedBufferAttribute(new Float32Array(capacity).fill(1), 1);
      mixAttr.setUsage(THREE.DynamicDrawUsage);
      geom.setAttribute("aMix", mixAttr);
      const hideAttr = new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1);
      hideAttr.setUsage(THREE.DynamicDrawUsage);
      geom.setAttribute("aHide", hideAttr);
      // Copie 0 = motif central (le pavage est trié par distance) : lui seul
      // garde ses 4 teintes par pièce.
      const flat = new Float32Array(capacity).fill(1);
      flat[0] = 0;
      geom.setAttribute("aFlat", new THREE.InstancedBufferAttribute(flat, 1));
    });
    return baseGeometries;
  }, [baseGeometries, capacity]);

  useEffect(
    () => () => {
      materials.forEach((m) => m.dispose());
      baseGeometries.forEach((g) => g.dispose());
    },
    [materials, baseGeometries]
  );

  const sim = useMemo(() => {
    const s = createSim(capacity, facetCount);
    s.motifR = Math.max(...facets.map(({ centroid }) => Math.hypot(centroid[0], centroid[1])), 1e-6);
    return s;
  }, [capacity, facetCount, facets]);

  const meshRefs = useRef([]);
  const veilRef = useRef(null);
  const veilMaterial = useMemo(() => createVeilMaterial(), []);
  const veilGeometry = useMemo(() => new THREE.PlaneGeometry(2, 2), []);
  const bufferSize = useMemo(() => new THREE.Vector2(), []);
  useEffect(
    () => () => {
      veilMaterial.dispose();
      veilGeometry.dispose();
    },
    [veilMaterial, veilGeometry]
  );
  const waves = useRef([]);
  const lastWave = useRef({ clickT: 0, at: 0 });
  const seenShades = useRef(null);
  const idleState = useRef({ step: 0, cycle: 0, t: 0, plan: null, fired: null, twistsFired: null, duration: 0 });
  const mountedAt = useRef(performance.now());

  // Rendu normal des pièces (fin de révélation, départ d'une transition).
  const resetMaterials = () => {
    sim.holeMode = false;
    materials.forEach((m) => {
      m.blending = THREE.NormalBlending;
      m.uniforms.uSolidMode.value = 0;
    });
  };

  const startTwist = (copy, ring, delta) => {
    const j = copy * RINGS.length + ring;
    if (copy >= sim.count || sim.twistActive[j]) return; // un twist à la fois par anneau
    sim.twistActive[j] = 1;
    sim.twistT[j] = 0;
    sim.twistFrom[j] = sim.ringAngle[j];
    sim.twistTo[j] = sim.ringAngle[j] + delta;
  };

  const fire = (plan, fired, t) => {
    const n = Math.min(plan.at.length, sim.total);
    for (let k = 0; k < n; k++) {
      if (!fired[k] && plan.vel[k] !== 0 && t >= plan.at[k]) {
        fired[k] = 1;
        sim.impulse[k] = plan.vel[k];
      }
    }
  };

  useFrame((state, delta) => {
    const { camera, gl } = state;
    const now = performance.now();
    const rect = gl.domElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    // ── Pavage ── recalculé seulement quand la trame ou le canvas changent.
    if (cellsRef) {
      const layout = layoutCopies(cellsRef.current, rect, worldWidth);
      if (layout && layout.key !== sim.layoutKey && !sim.exiting) {
        if (layout.points.length > sim.capacity) {
          // Plus de copies que d'instances prévues : on agrandit (remonte les
          // meshes) avec un peu de marge pour les petits resize suivants.
          setCapacity(Math.ceil(layout.points.length / 8) * 8);
        }
        // Retrait brutal d'un éventuel hex d'étiquette : les indices de copies
        // vont changer (resize pendant un survol, cas marginal).
        if (sim.holdCopy >= 0) {
          for (let k = sim.holdCopy * facetCount; k < (sim.holdCopy + 1) * facetCount; k++) {
            sim.spin[k] = 0;
            sim.angVel[k] = 0;
            sim.coasting[k] = 0;
          }
          sim.copyHold.fill(0);
          sim.copyHide.fill(0);
          sim.holdCopy = -1;
        }
        sim.layoutKey = layout.key;
        sim.u = layout.u;
        sim.count = Math.min(layout.points.length, sim.capacity);
        sim.total = sim.count * facetCount;
        for (let c = 0; c < sim.count; c++) {
          sim.offsets[c * 2] = layout.points[c][0];
          sim.offsets[c * 2 + 1] = layout.points[c][1];
          sim.copyR[c] = Math.hypot(...layout.points[c]) / worldWidth;
        }
        meshRefs.current.forEach((mesh) => mesh && (mesh.count = sim.count));
      }
    }

    // ── Souris ──
    // Position lue sur les coordonnées écran du dernier événement (le canvas
    // est sous la typo et les cartes : les événements r3f ne l'atteignent
    // pas), vitesse venue des horodatages réels (px/s) convertie en unités
    // monde. Au-delà de STALE_MS sans nouvel événement, le curseur est
    // considéré à l'arrêt — sinon la dernière vitesse continuerait de pousser.
    const { halfW, halfH } = halfView(camera);
    const p = pointerPxRef.current;
    const [mouseX, mouseY] = screenToWorld(p.x, p.y, rect, camera);
    const stale = !p.t || now - p.t > STALE_MS;
    const mvx = stale ? 0 : p.vx * ((2 * halfW) / rect.width);
    const mvy = stale ? 0 : -p.vy * ((2 * halfH) / rect.height);
    const mouseMoving = !sim.exiting && pointerActiveRef.current && Math.hypot(mvx, mvy) > MIN_MOUSE_SPEED;

    // ── Sortie vers un projet ──
    // Toutes les copies passent en "retournées et effacées" ; l'onde remplace
    // tout ce qui était planifié (sinon une impulsion tardive relancerait une
    // pièce déjà effacée, qui réapparaîtrait en plein tour).
    //
    // Deux départs possibles :
    // - depuis l'accueil ("home") : les pièces bleues s'effacent en demi-tour ;
    // - depuis une page ("cover") : le canvas vient d'être monté par-dessus la
    //   page ; des pièces pleines couleur de fond partent du point de clic et
    //   la recouvrent, le voile grandit derrière elles. Horloge = instant du
    //   clic, pour rattraper le temps de montage du canvas.
    const pxPerWorld = rect.height / (2 * halfH);
    const originPx = exitOrigin && [exitOrigin.x - rect.left, exitOrigin.y - rect.top];
    const farthestPx =
      originPx && Math.hypot(Math.max(originPx[0], rect.width - originPx[0]), Math.max(originPx[1], rect.height - originPx[1]));
    if (exitOrigin && exitOrigin.t !== sim.exitT) {
      sim.exitT = exitOrigin.t;
      sim.exiting = true;
      sim.dormantHidden = false;
      sim.lastOrigin = exitOrigin;
      resetMaterials();
      sim.copyHold.fill(1);
      sim.copyHide.fill(1);
      idleState.current.plan = null;
      const origin = screenToWorld(exitOrigin.x, exitOrigin.y, rect, camera);
      if (exitMode === "cover") {
        sim.passMode = true;
        materials.forEach((m) => (m.uniforms.uSolidMode.value = 1));
        measurePieces(sim, facets, pivots);
        snapToBack(sim);
        waves.current = [
          {
            t: (now - exitOrigin.t) / 1000,
            plan: planPassWave(sim, origin, pxPerWorld, farthestPx, false),
            fired: new Uint8Array(sim.total),
          },
        ];
      } else {
        waves.current = [
          { t: 0, plan: planWave(origin, sim, { duration: EXIT_WAVE_S, impulse: EXIT_IMPULSE }), fired: new Uint8Array(sim.total) },
        ];
      }
    }

    // ── Fin de transition, arrivée sur l'accueil ──
    // Le canvas redescend sous l'accueil (voir HomeBackdrop) : retour au rendu
    // normal, et les pièces bleues réapparaissent en demi-tour, en onde depuis
    // le point de clic. Même chose au réveil sans transition (retour navigateur
    // depuis une page projet), depuis le centre.
    if (!exitOrigin && !dormant && (sim.exiting || sim.dormantHidden)) {
      if (!sim.exiting) sim.lastOrigin = null;
      sim.exiting = false;
      sim.passMode = false;
      sim.dormantHidden = false;
      resetMaterials();
      sim.copyHold.fill(0);
      measurePieces(sim, facets, pivots);
      snapToBack(sim);
      const from = sim.lastOrigin ?? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      const origin = screenToWorld(from.x, from.y, rect, camera);
      waves.current = [
        { t: 0, plan: planWave(origin, sim, { duration: ENTER_WAVE_S, impulse: EXIT_IMPULSE }), fired: new Uint8Array(sim.total) },
      ];
    }

    // ── Voile ── (pause et onde inversée)
    const veil = veilRef.current;
    if (veil) {
      veil.visible = Boolean(exitOrigin && (veiled || exitMode === "cover"));
      if (veil.visible) {
        if (veiled && !sim.holeMode) {
          sim.holeMode = true;
          materials.forEach((m) => {
            applyHoleBlending(m);
            m.uniforms.uSolidMode.value = 0;
          });
        }
        materials.forEach((m) => m.uniforms.uSolid.value.set(...palette.bg));
        const u = veilMaterial.uniforms;
        gl.getDrawingBufferSize(bufferSize);
        u.uBufferHeight.value = bufferSize.y;
        u.uDpr.value = bufferSize.y / rect.height;
        u.uBg.value.set(...palette.bg);
        u.uOrigin.value.set(...originPx);
        // Le bord suit le moment où les pièces qu'il atteint sont de face :
        // il grandit derrière elles au recouvrement, se referme à la révélation.
        const farthest = farthestPx + VEIL_FEATHER;
        if (revealStart) {
          u.uRadius.value = farthest * (1 - clamp01(((now - revealStart) / 1000 - REVEAL_PEAK_S) / REVEAL_WAVE_S));
        } else if (!veiled) {
          u.uRadius.value = farthest * clamp01(((now - exitOrigin.t) / 1000 - REVEAL_PEAK_S) / REVEAL_WAVE_S);
        } else {
          u.uRadius.value = farthest;
        }
      }
    }

    // ── Révélation de la page projet ──
    // Le canvas est passé au-dessus de la page, sans dégradé d'opacité (voir
    // HomeBackdrop dans App et global.css), voile posé. Les pièces encore en route vers leur face arrière y sont calées d'un
    // coup (elles sont déjà effacées), puis chacune part pour un tour complet
    // quand le front l'atteint — des bords vers le point de clic.
    if (revealStart && exitOrigin && revealStart !== sim.revealT) {
      sim.revealT = revealStart;
      sim.passMode = true;
      snapToBack(sim);
      const origin = screenToWorld(exitOrigin.x, exitOrigin.y, rect, camera);
      waves.current = [
        {
          t: (now - revealStart) / 1000,
          plan: planPassWave(sim, origin, pxPerWorld, farthestPx, true),
          fired: new Uint8Array(sim.total),
        },
      ];
    }

    // ── Sommeil ── (page projet, canvas invisible)
    // Chaque frame rendue en sommeil ne dessine que des pièces effacées : au
    // réveil, le canvas redevient visible avec cette image-là à l'écran, avant
    // que la première frame de la transition ne soit rendue.
    if (dormant && !exitOrigin) {
      if (sim.exiting) {
        // Transition terminée sur une page projet.
        sim.exiting = false;
        sim.passMode = false;
        resetMaterials();
      }
      sim.dormantHidden = true;
      sim.copyHold.fill(1);
      sim.copyHide.fill(1);
      snapToBack(sim);
      waves.current = [];
    }

    // ── Hex d'étiquette ──
    // Copie posée sur l'hex voisin de la carte survolée, du côté où ses infos
    // s'affichent (voir HexLabel dans HoneycombGrid).
    let holdCopy = sim.exiting ? sim.holdCopy : -1;
    let holdOrigin = null;
    const hover = !sim.exiting && labelHoverRef?.current;
    const hoveredCell = hover && cellsRef?.current[hover.slotIdx]?.getBoundingClientRect();
    if (hoveredCell?.width) {
      holdOrigin = screenToWorld(...centerOf(hoveredCell), rect, camera);
      const dir = hover.side === "left" ? -1 : 1;
      const tx = holdOrigin[0] + dir * sim.u[0];
      const ty = holdOrigin[1] + dir * sim.u[1];
      let best = worldWidth / 2;
      for (let c = 0; c < sim.count; c++) {
        const d = Math.hypot(sim.offsets[c * 2] - tx, sim.offsets[c * 2 + 1] - ty);
        if (d < best) {
          best = d;
          holdCopy = c;
        }
      }
    }
    if (holdCopy !== sim.holdCopy) {
      if (sim.holdCopy >= 0) {
        sim.copyHold[sim.holdCopy] = 0;
        waves.current.push({ t: 0, plan: planCopyFlip(sim.holdOrigin, sim, sim.holdCopy), fired: new Uint8Array(sim.total) });
      }
      if (holdCopy >= 0) {
        sim.copyHold[holdCopy] = 1;
        sim.copyHide[holdCopy] = 1;
        sim.holdOrigin = holdOrigin;
        waves.current.push({ t: 0, plan: planCopyFlip(holdOrigin, sim, holdCopy), fired: new Uint8Array(sim.total) });
      }
      sim.holdCopy = holdCopy;
    }

    // ── Onde de choc ──
    // Clic n'importe où sur la page (y compris sur le switch de thème).
    const click = clickRef.current;
    if (click.t && click.t !== lastWave.current.clickT && !sim.exiting) {
      const origin = screenToWorld(click.x, click.y, rect, camera);
      waves.current.push({ t: 0, plan: planWave(origin, sim), fired: new Uint8Array(sim.total) });
      lastWave.current = { clickT: click.t, at: now };
    }

    // ── Changement de thème ──
    // L'ancienne palette devient le point de départ, la nouvelle l'arrivée ;
    // chaque pièce bascule pendant le tour qu'on lui fait faire. Au clic,
    // l'onde partie du switch s'en charge ; sans clic récent (clavier…),
    // onde depuis le centre.
    if (seenShades.current !== palette) {
      const first = !seenShades.current;
      seenShades.current = palette;
      materials.forEach((m, ring) => {
        palette.rings[ring].forEach((rgb, face) => {
          if (first) m.uniforms.uFrom.value[face].set(...rgb);
          else m.uniforms.uFrom.value[face].copy(m.uniforms.uTo.value[face]);
          m.uniforms.uTo.value[face].set(...rgb);
        });
        if (first) m.uniforms.uCopyFrom.value.set(...palette.copy);
        else m.uniforms.uCopyFrom.value.copy(m.uniforms.uCopyTo.value);
        m.uniforms.uCopyTo.value.set(...palette.copy);
      });
      if (!first) {
        sim.fxSince = now;
        for (let k = 0; k < sim.total; k++) {
          sim.fxPending[k] = 1;
          sim.fxProgress[k] = 0;
          // Déjà lancée (onde partie au pointerdown, juste avant le changement
          // de thème) avec au moins un demi-tour devant elle : la bascule suit ce tour.
          sim.fxBound[k] = sim.coasting[k] && Math.abs(sim.coastTarget[k] - sim.spin[k]) > Math.PI ? 1 : 0;
          sim.fxFrom[k] = sim.spin[k];
          sim.fxTo[k] = sim.coastTarget[k];
        }
        if (now - lastWave.current.at > THEME_WAVE_WINDOW_MS) {
          waves.current.push({ t: 0, plan: planWave([0, 0], sim), fired: new Uint8Array(sim.total) });
          lastWave.current = { ...lastWave.current, at: now };
        }
      }
    }

    waves.current = waves.current.filter((wave) => {
      wave.t += delta;
      fire(wave.plan, wave.fired, wave.t);
      for (let k = 0; k < wave.fired.length; k++) if (!wave.fired[k] && wave.plan.vel[k] !== 0) return true;
      return false;
    });

    // ── Rotations d'anneaux ── (vont toujours au bout, même si la souris
    // reprend la main : un anneau ne s'arrête jamais entre deux crans)
    for (let j = 0; j < sim.count * RINGS.length; j++) {
      if (!sim.twistActive[j]) continue;
      const ring = j % RINGS.length;
      sim.twistT[j] += delta;
      const k = clamp01(sim.twistT[j] / TWIST_DURATION);
      const turn = easeInOutCubic(clamp01((k - 0.2) / 0.6));
      sim.ringLift[j] = TWIST_LIFT[ring] * smoothstep(0, 0.22, k) * (1 - smoothstep(0.78, 1, k));
      sim.ringAngle[j] = sim.twistFrom[j] + (sim.twistTo[j] - sim.twistFrom[j]) * turn;
      if (k >= 1) {
        sim.ringAngle[j] = sim.twistTo[j] % TWO_PI; // symétrie d'1/6 de tour : visuellement identique
        sim.ringLift[j] = 0;
        sim.twistActive[j] = 0;
      }
    }

    // ── Boucle d'animations automatiques ──
    // Au-delà de IDLE_DELAY sans mouvement souris, on enchaîne les motifs en
    // boucle ; le moindre mouvement reprend la main immédiatement (les pièces
    // déjà lancées finissent simplement leur course, sans à-coup).
    const st = idleState.current;
    const lastMove = lastActivityRef.current || mountedAt.current;
    if (sim.exiting || now - lastMove < IDLE_DELAY * 1000) {
      st.plan = null;
      st.t = 0;
    } else {
      if (!st.plan) {
        const kind = IDLE_SEQUENCE[st.step % IDLE_SEQUENCE.length];
        st.plan = planIdlePattern(kind, sim, st.cycle);
        st.fired = new Uint8Array(sim.total);
        st.twistsFired = new Uint8Array(st.plan.twists.length);
        let lastImpulse = 0;
        for (let k = 0; k < st.plan.at.length; k++) if (st.plan.vel[k] !== 0) lastImpulse = Math.max(lastImpulse, st.plan.at[k]);
        const lastTwist = st.plan.twists.reduce((mx, tw) => Math.max(mx, tw.at + TWIST_DURATION), 0);
        st.duration = Math.max(lastImpulse + SETTLE_PAD, lastTwist + 0.9);
        st.t = 0;
      }
      st.t += delta;
      fire(st.plan, st.fired, st.t);
      st.plan.twists.forEach((tw, i) => {
        if (!st.twistsFired[i] && st.t >= tw.at) {
          st.twistsFired[i] = 1;
          startTwist(tw.copy, tw.ring, tw.delta);
        }
      });
      if (st.t >= st.duration) {
        st.plan = null;
        st.step += 1;
        if (st.step % IDLE_SEQUENCE.length === 0) st.cycle += 1;
      }
    }

    // Une copie libérée reste "effaçable" jusqu'à ce que toutes ses pièces
    // soient revenues à plat — sinon elles réapparaîtraient d'un coup en
    // plein demi-tour. Ensuite, un roulis ordinaire ne l'efface plus.
    for (let c = 0; c < sim.count; c++) {
      if (!sim.copyHide[c] || sim.copyHold[c]) continue;
      let settled = true;
      for (let k = c * facetCount; k < (c + 1) * facetCount && settled; k++) {
        if (sim.coasting[k] || sim.impulse[k] !== 0 || Math.cos(sim.spin[k]) < 0.9999) settled = false;
      }
      if (settled) sim.copyHide[c] = 0;
    }

    // ── Pièces ──
    const meshes = meshRefs.current;
    const themeActive = sim.fxSince > 0;
    let themePending = false;

    for (let c = 0; c < sim.count; c++) {
      const ox = sim.offsets[c * 2];
      const oy = sim.offsets[c * 2 + 1];
      for (let f = 0; f < facetCount; f++) {
        const mesh = meshes[f];
        if (!mesh) continue;
        const k = c * facetCount + f;
        const ring = RING_INDEX_OF(f);
        const j = c * RINGS.length + ring;
        const ringAngle = sim.ringAngle[j];
        const cosR = Math.cos(ringAngle);
        const sinR = Math.sin(ringAngle);
        const { centroid, angle } = facets[f];
        const [px, py] = pivots[ring];
        const dx = centroid[0] - px;
        const dy = centroid[1] - py;
        const wx = ox + px + dx * cosR - dy * sinR;
        const wy = oy + py + dx * sinR + dy * cosR;
        const ax = angle + ringAngle;
        sim.wx[k] = wx;
        sim.wy[k] = wy;
        sim.axis[k] = ax;

        // Impulsion venue du chef d'orchestre (animations automatiques, onde
        // de choc) : on réinjecte une vitesse angulaire, puis la suite est
        // exactement celle du survol souris.
        if (sim.impulse[k] !== 0) {
          sim.angVel[k] = sim.impulse[k];
          sim.impulse[k] = 0;
          sim.coasting[k] = 0;
        }

        // Survol : le caisson "roule" sur son grand axe au passage du curseur
        // — la vitesse suit celle de la souris projetée sur l'axe de la pièce.
        const pushing = mouseMoving && Math.hypot(mouseX - wx, mouseY - wy) < HOVER_RADIUS;

        if (pushing) {
          // Prise en main directe : un flick rapide ne survole une pièce que
          // pendant 1-2 frames, trop court pour un lissage progressif.
          const roll = (mvx * -Math.sin(ax) + mvy * Math.cos(ax)) * ROLL_GAIN;
          sim.angVel[k] = Math.max(-MAX_ANG_VEL, Math.min(MAX_ANG_VEL, roll));
          sim.coasting[k] = 0;
        } else if (!sim.coasting[k] && Math.abs(sim.angVel[k]) > STOP_VEL) {
          // Le curseur vient de lâcher la pièce : roue libre à décélération
          // CONSTANTE, calculée pour qu'elle s'immobilise pile sur sa face de
          // repos dans le sens où elle allait — la face avant, ou la face
          // arrière (claire) si sa copie porte une étiquette.
          const dir = Math.sign(sim.angVel[k]);
          const v0 = Math.abs(sim.angVel[k]);
          const spin = sim.spin[k];
          const phase = sim.copyHold[c] ? Math.PI : 0;
          // Où elle s'arrêterait d'elle-même à la décélération de référence…
          const naturalStop = spin + (dir * v0 * v0) / (2 * DECEL);
          // …arrondi à la face de repos la plus proche, jamais en deçà de la
          // prochaine dans le sens en cours (jamais de retour en arrière).
          const nearest = Math.round((naturalStop - phase) / TWO_PI) * TWO_PI + phase;
          const nextAhead =
            dir > 0
              ? Math.ceil((spin - phase) / TWO_PI + 1e-6) * TWO_PI + phase
              : Math.floor((spin - phase) / TWO_PI - 1e-6) * TWO_PI + phase;
          // En sortie, toujours la prochaine face de repos : un tour et demi
          // ferait réapparaître la pièce au passage de sa face avant.
          const target = sim.exiting ? nextAhead : dir > 0 ? Math.max(nearest, nextAhead) : Math.min(nearest, nextAhead);
          const d = Math.abs(target - spin);
          // Plancher de vitesse : une pièce à peine effleurée finit son tour
          // en un temps borné plutôt que de ramper indéfiniment.
          const v = Math.max(v0, (2 * d) / MAX_SETTLE);
          sim.angVel[k] = dir * v;
          sim.coastDir[k] = dir;
          sim.coastDecel[k] = (v * v) / (2 * d); // s'annule pile sur la cible
          sim.coastTarget[k] = target;
          sim.coasting[k] = 1;

          if (sim.fxPending[k]) {
            if (!sim.fxBound[k]) {
              sim.fxBound[k] = 1;
              sim.fxFrom[k] = spin;
            }
            sim.fxTo[k] = target;
          }
        }

        if (sim.coasting[k]) {
          const dir = sim.coastDir[k];
          sim.angVel[k] -= dir * sim.coastDecel[k] * delta;
          sim.spin[k] += sim.angVel[k] * delta;
          // Vitesse épuisée ou cible atteinte → calage exact sur la cible.
          if (sim.angVel[k] * dir <= 0 || (sim.spin[k] - sim.coastTarget[k]) * dir >= 0) {
            sim.spin[k] = sim.coastTarget[k];
            sim.angVel[k] = 0;
            sim.coasting[k] = 0;
          }
        } else if (pushing) {
          sim.spin[k] += sim.angVel[k] * delta;
        }

        // Bascule de thème : l'avancement suit le tour de la pièce (fondu en
        // secours si rien ne la fait tourner). Jamais de retour en arrière.
        let mixValue = 1;
        if (themeActive && sim.fxPending[k]) {
          let prog;
          if (sim.fxBound[k]) {
            const span = Math.abs(sim.fxTo[k] - sim.fxFrom[k]);
            prog = span > 1e-6 ? Math.abs(sim.spin[k] - sim.fxFrom[k]) / span : 1;
          } else {
            prog = (now - sim.fxSince - THEME_FALLBACK_MS) / THEME_FADE_MS;
          }
          sim.fxProgress[k] = Math.max(sim.fxProgress[k], clamp01(prog));
          if (sim.fxProgress[k] >= 1) {
            sim.fxPending[k] = 0;
          } else {
            themePending = true;
            mixValue = smoothstep(0.1, 0.9, sim.fxProgress[k]);
          }
        }
        mesh.geometry.attributes.aMix.array[c] = mixValue;
        // Effacement suivant le demi-tour : invisible sur la face arrière.
        // En sortie, jamais de retour en arrière — une pièce déjà lancée au
        // clic peut repasser par sa face avant avant de se poser.
        // Pendant les ondes de passage, fenêtre plus serrée autour de la face
        // avant : la pièce ne fait que passer, le front reste une bande étroite.
        const back = (1 - Math.cos(sim.spin[k])) / 2;
        let hide = !sim.copyHide[c] ? 0 : sim.passMode ? smoothstep(0.04, 0.4, back) : smoothstep(0.1, 0.8, back);
        if (sim.exiting && !sim.passMode) {
          hide = Math.max(hide, sim.hideLevel[k]);
          sim.hideLevel[k] = hide;
        }
        mesh.geometry.attributes.aHide.array[c] = hide;

        // Matrice d'instance = translation · Rz(axe) · Rx(roulis), écrite à la main.
        const cz = Math.cos(ax);
        const sz = Math.sin(ax);
        const cx = Math.cos(sim.spin[k]);
        const sx = Math.sin(sim.spin[k]);
        const e = mesh.instanceMatrix.array;
        const o = c * 16;
        e[o] = cz; e[o + 1] = sz; e[o + 2] = 0; e[o + 3] = 0;
        e[o + 4] = -sz * cx; e[o + 5] = cz * cx; e[o + 6] = sx; e[o + 7] = 0;
        e[o + 8] = sz * sx; e[o + 9] = -cz * sx; e[o + 10] = cx; e[o + 11] = 0;
        e[o + 12] = wx; e[o + 13] = wy; e[o + 14] = RING_Z[RINGS[ring]] + sim.ringLift[j]; e[o + 15] = 1;
      }
    }

    if (themeActive && !themePending) sim.fxSince = 0;
    meshes.forEach((mesh) => {
      if (!mesh) return;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.geometry.attributes.aMix.needsUpdate = true;
      mesh.geometry.attributes.aHide.needsUpdate = true;
    });
  });

  return (
    <group>
      <mesh ref={veilRef} geometry={veilGeometry} material={veilMaterial} frustumCulled={false} renderOrder={-1} visible={false} />
      {facets.map((_, f) => (
        <instancedMesh
          key={`${capacity}-${f}`}
          ref={(el) => {
            meshRefs.current[f] = el;
            if (el) {
              el.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
              el.count = Math.min(sim.count, capacity);
            }
          }}
          args={[geometries[f], materials[RING_INDEX_OF(f)], capacity]}
          frustumCulled={false}
        />
      ))}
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

// Cale le motif central sur la cellule centrale du honeycomb : même largeur
// à l'écran, même centre. La cellule suit déjà la règle de taille des autres
// hexagones (vw ET vh, voir hexVars dans HoneycombGrid) — on la mesure plutôt
// que de la recalculer, pour ne jamais diverger. Mesure à chaque frame :
// deux getBoundingClientRect sans layout invalidé ne coûtent rien, et ça suit
// aussi les transform CSS (entrée animée de la colonne) que ResizeObserver
// ne voit pas.
//
// Pose aussi le dégradé d'opacité radial du champ : 100 % sur la cellule
// centrale, 5 % sur les bords du canvas — la typo et les menus des colonnes
// latérales restent lisibles par-dessus.
function AnchorCamera({ cellsRef, worldWidth }) {
  const { camera, gl } = useThree();
  const lastMask = useRef("");

  useFrame(() => {
    const a = cellRect(cellsRef.current, CENTER_SLOT);
    const c = gl.domElement.getBoundingClientRect();
    if (!a.width || !c.width || !c.height) return;

    if (camera.fov !== ANCHORED_FOV) camera.fov = ANCHORED_FOV;
    const worldPerPx = worldWidth / a.width;
    const distance = (c.height * worldPerPx) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    // Décalage du centre de la cellule par rapport au centre du canvas —
    // la caméra part dans l'autre sens pour que l'origine du motif s'y place.
    const [ax, ay] = centerOf(a);
    const x = -(ax - (c.left + c.width / 2)) * worldPerPx;
    const y = (ay - (c.top + c.height / 2)) * worldPerPx;

    const p = camera.position;
    if (Math.abs(p.z - distance) > 1e-3 || Math.abs(p.x - x) > 1e-4 || Math.abs(p.y - y) > 1e-4) {
      p.set(x, y, distance);
      camera.updateProjectionMatrix();
    }

    // Ellipse qui touche les bords les plus éloignés du centre ; le plateau à
    // 100 % couvre au moins la hauteur de la cellule centrale.
    const mx = ax - c.left;
    const my = ay - c.top;
    const radius = Math.min(Math.max(mx, c.width - mx), Math.max(my, c.height - my));
    const plateau = Math.min(100, (a.height / 2 / radius) * 100);
    const mask = `radial-gradient(ellipse farthest-side at ${mx.toFixed(1)}px ${my.toFixed(1)}px, #000 ${plateau.toFixed(1)}%, rgba(0,0,0,0.05) 100%)`;
    if (mask !== lastMask.current) {
      lastMask.current = mask;
      gl.domElement.style.maskImage = mask;
      gl.domElement.style.webkitMaskImage = mask;
    }
  });

  return null;
}

export default function HexCanvas({
  color = "#1A4B5C",
  bgColor = "#FAFAF8",
  cameraDistance = 7.5,
  cellsRef,
  labelHoverRef,
  exitOrigin = null,
  exitMode = "home",
  veiled = false,
  revealStart = null,
  sizeRef,
  pointerActiveRef = { current: false },
  pointerPxRef = { current: { x: 0, y: 0, vx: 0, vy: 0, t: 0 } },
  lastActivityRef = { current: 0 },
  clickRef = { current: { x: 0, y: 0, t: 0 } },
  // En sommeil (fond monté d'avance sur une page projet, invisible) : pas de
  // boucle de rendu, seulement les frames déclenchées par React — shaders et
  // géométries sont prêts quand une transition le réveille.
  dormant = false,
}) {
  const initial = sizeRef.current;
  const facets = useMemo(() => buildMotifFacets(PATHS, OUTER_T, INNER_T, { spacing: SPACING }), []);
  const worldWidth = useMemo(() => motifWidth(facets), [facets]);
  return (
    <Canvas
      frameloop={dormant ? "demand" : "always"}
      dpr={[1, 1.5]}
      gl={{ alpha: true, antialias: true }}
      camera={{ position: [0, 0, cameraDistance], fov: 38 }}
      size={initial.width && initial.height ? initial : undefined}
      style={{ width: "100%", height: "100%" }}
    >
      {cellsRef && <AnchorCamera cellsRef={cellsRef} worldWidth={worldWidth} />}
      <MotifField
        facets={facets}
        worldWidth={worldWidth}
        cellsRef={cellsRef}
        labelHoverRef={labelHoverRef}
        exitOrigin={exitOrigin}
        exitMode={exitMode}
        veiled={veiled}
        revealStart={revealStart}
        dormant={dormant}
        color={color}
        bgColor={bgColor}
        pointerActiveRef={pointerActiveRef}
        pointerPxRef={pointerPxRef}
        lastActivityRef={lastActivityRef}
        clickRef={clickRef}
      />
      <ForceSize sizeRef={sizeRef} />
    </Canvas>
  );
}
