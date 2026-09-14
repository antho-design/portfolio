// Une seule scène WebGL (HexScene) active à la fois : monter un second
// <Canvas> react-three-fiber pendant qu'un premier tourne déjà (ex. le motif
// de la home encore affiché sous une transition de page) peut échouer
// silencieusement (canvas jamais initialisé, figé à 300×150). Le nouvel
// arrivant prend la main, l'ancien retombe sur son rendu 2D existant.
let current = null;

export function claimHexSlot(demote) {
  if (current) current.demote();
  const token = { demote };
  current = token;
  return () => {
    if (current === token) current = null;
  };
}
