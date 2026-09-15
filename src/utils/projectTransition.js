// Transitions en ondes (accueil ↔ projet, projet → projet) : minutage partagé
// entre App (blocs DOM, séquence) et HexCanvas (motif 3D). Clic → onde de choc
// vers l'écran uni → pause → onde inversée (des bords vers le point de clic)
// qui découvre la page de destination.

// ── Première onde, depuis l'accueil : l'accueil s'efface depuis la carte ──
export const EXIT_WAVE_S = 0.9; // étalement du front sur les pièces du motif
export const EXIT_DOM_SPREAD_S = 0.8; // étalement des délais sur les blocs DOM
export const EXIT_MS = 1400; // pièces et blocs entièrement effacés

// ── Pause : écran blanc, la page projet se monte sous le voile ──
export const PAUSE_MS = 300;

// ── Seconde onde : le motif reconstruit la page projet ──
// Chaque pièce touchée par le front fait un tour complet : elle réapparaît,
// passe de face, puis s'efface en laissant voir la page derrière elle.
export const REVEAL_WAVE_S = 1.4; // trajet du front, des bords au point de clic
export const REVEAL_TURN_S = 1.0; // durée du tour complet d'une pièce
// Instant où une pièce est de face après son départ (décélération constante
// sur un tour : 4x − 2x² = 1, soit x = 1 − √2/2) — le voile s'ouvre à ce moment.
export const REVEAL_PEAK_S = (1 - Math.SQRT1_2) * REVEAL_TURN_S;
// Fin de transition dès que le voile est entièrement ouvert : les pièces
// encore en tour ne percent plus rien, elles sont invisibles.
export const REVEAL_MS = Math.round((REVEAL_PEAK_S + REVEAL_WAVE_S) * 1000) + 60;

// ── Première onde, depuis une page projet : des pièces couleur de fond ──
// recouvrent la page depuis le point de clic (même onde que la révélation,
// jouée vers l'extérieur) ; écran uni quand le voile a atteint le dernier coin.
export const COVER_MS = Math.round((REVEAL_PEAK_S + REVEAL_WAVE_S) * 1000) + 60;

// ── Arrivée sur l'accueil : les pièces bleues réapparaissent en onde ──
export const ENTER_WAVE_S = 0.9;
