# Contenu du portfolio (archivé pour la refonte)

Tous les textes et images de l'ancien site, mis de côté pour être réutilisés
dans la nouvelle version. Rien ici n'est chargé par le site actuel.

Le code de l'ancien site (mise en page, composants, animations) reste
consultable sur la branche `main` et sur `feat/motif-hexa-3d`.

## Organisation

```
content/
├── texts/
│   ├── projects.js  ← projets, détails de chaque projet, parcours, compétences (FR + EN)
│   ├── ui.js        ← textes d'interface : navigation, accueil, manifeste, à propos… (FR + EN)
│   └── site.js      ← liens, métadonnées, titres d'onglet, couleurs des projets,
│                      outils, portrait, liste de la galerie, mentions légales
└── assets/          ← images et fichiers, rangés comme dans l'ancien dossier public/
    ├── apec/  autossimo/  cerfal/  cetelem/  globedreamers/  npc/  ypo/
    ├── apec-card.png, autossimo-card.png  ← visuels de cartes
    ├── mask-group.png                     ← portrait (page À propos)
    ├── cv-anthonin-sautet.pdf
    └── motif.svg                          ← motif géométrique d'origine
```

Les chemins d'images dans les textes (ex. `"/apec/agenda-cover.png"`)
correspondent à `content/assets/apec/agenda-cover.png`. Pour les réutiliser
tels quels, il suffit de recopier le contenu de `content/assets/` dans `public/`.

Les fichiers de `texts/` sont des modules JavaScript : on peut les importer
directement, par exemple `import { PROJECTS } from "../content/texts/projects.js"`.

## Projets

Chaque projet a une version française (`PROJECTS`, `PROJECT_DETAILS`) et
anglaise (`PROJECTS_EN`, `PROJECT_DETAILS_EN`), avec le même `id`.

| Projet | id | Année | Type | Images |
|---|---|---|---|---|
| Le design lab | `le-design-lab` | 2025 – 2026 | groupe | 1 |
| ↳ Cetelem | `cetelem` | 2026 | page détaillée | 8 |
| ↳ YPO Paris | `ypo` | 2025 | page détaillée | 8 |
| Apec | `apec` | 2023 – 2025 | groupe | 4 |
| ↳ Agenda | `apec-agenda` | 2023 – 2024 | page détaillée | 7 |
| ↳ Demandes | `apec-demande` | 2024 | page détaillée | 3 |
| ↳ Relation Client | `apec-relation-client` | 2024 | page détaillée | 3 |
| ↳ Proposition Active | `apec-proposition-active` | 2024 – 2025 | page détaillée | 3 |
| ↳ Éditeur de Compétences | `apec-editeur` | 2025 | page détaillée | 3 |
| Autossimo | `autossimo` | 2022 | page détaillée | 18 |
| NPC Pérou | `npc` | 2021 | page détaillée | 9 |
| CFA Cerfal | `cerfal` | 2020 | page détaillée | 10 |
| Globedreamers | `globedreamers` | 2019 – 2021 | page détaillée | 10 |

Une page détaillée contient en général : `intro`, `context`, `problematique`,
`methodology` (phases), `resultat`, `impact`, et `images` (cover, context,
phases, resultat).

Certaines images de `assets/` n'étaient pas utilisées par l'ancien site
(variantes d'écrans Cetelem, YPO, Apec…). Elles sont gardées au cas où.

## À savoir

- **Galerie photo de la page À propos** : les photos (liste dans
  `GALLERY_PHOTOS`, `site.js`) étaient servies depuis `/gallery/` mais n'ont
  jamais été ajoutées au dépôt. Il faudra les remettre dans `assets/gallery/`.
