import * as THREE from "three";

function parseNumbers(str) {
  return str.match(/-?\d+\.?\d*/g).map(Number);
}

function parseMatrix(str) {
  const [a, b, c, d, e, f] = parseNumbers(str);
  return { a, b, c, d, e, f };
}

function applyMatrix([x, y], m) {
  return [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f];
}

function pathToPoints(d) {
  const nums = parseNumbers(d);
  const pts = [];
  for (let i = 0; i < nums.length; i += 2) pts.push([nums[i], nums[i + 1]]);
  return pts;
}

function centroidOf(pts) {
  const n = pts.length;
  const sum = pts.reduce(([sx, sy], [x, y]) => [sx + x, sy + y], [0, 0]);
  return [sum[0] / n, sum[1] / n];
}

// Direction de la paire de sommets la plus éloignée — approximation robuste
// du "grand axe" d'un quadrilatère sans faire de vraie PCA.
function longAxisAngle(pts) {
  let best = 0;
  let bestAngle = 0;
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      const dx = pts[j][0] - pts[i][0];
      const dy = pts[j][1] - pts[i][1];
      const d2 = dx * dx + dy * dy;
      if (d2 > best) {
        best = d2;
        bestAngle = Math.atan2(dy, dx);
      }
    }
  }
  return bestAngle;
}

/**
 * Reproduit les facettes du motif hexagonal (mêmes transforms que
 * HexPattern/MotifSVG) sous une forme prête pour une rotation individuelle
 * "autour de son grand axe" : pour chaque facette — sa forme en coordonnées
 * locales (centrée sur son propre centroïde, réalignée pour que le grand axe
 * coïncide avec l'axe local X), son centroïde dans le repère du motif, et
 * l'angle à réappliquer pour retrouver son orientation d'origine.
 */
export function buildMotifFacets(
  paths,
  outerT,
  innerT,
  { center = [52, 60], scale = 1 / 24, spacing = 0 } = {}
) {
  const outerM = parseMatrix(outerT);
  const innerM = parseMatrix(innerT);

  return paths.map((d) => {
    const pts = pathToPoints(d)
      .map((p) => applyMatrix(p, innerM))
      .map((p) => applyMatrix(p, outerM))
      .map(([x, y]) => [(x - center[0]) * scale, -(y - center[1]) * scale]);

    const [cx, cy] = centroidOf(pts);
    const angle = longAxisAngle(pts);
    const cos = Math.cos(-angle);
    const sin = Math.sin(-angle);

    // Pièces à taille pleine — la forme locale n'est pas rétrécie.
    const localPts = pts.map(([x, y]) => {
      const dx = x - cx;
      const dy = y - cy;
      return [dx * cos - dy * sin, dx * sin + dy * cos];
    });

    const shape = new THREE.Shape();
    localPts.forEach(([x, y], i) => (i === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y)));
    shape.closePath();

    // Écarte chaque pièce radialement depuis le centre du motif (pas de
    // rétrécissement individuel) — ouvre un interstice pour que le volume
    // (profondeur + rotation) ne fasse plus se chevaucher les voisines.
    const centroid = [cx * (1 + spacing), cy * (1 + spacing)];

    return { shape, centroid, angle };
  });
}
