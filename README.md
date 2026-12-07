# Portfolio Anthonin Sautet

Portfolio de Product Designer construit avec **React + Vite**.

## Prérequis

- [Node.js](https://nodejs.org/) version 18 ou supérieure
- [Git](https://git-scm.com/)
- [VS Code](https://code.visualstudio.com/)

## Installation

```bash
# 1. Ouvrir le dossier dans VS Code, puis ouvrir le terminal (Ctrl + `)

# 2. Installer les dépendances
npm install

# 3. Lancer le serveur de développement
npm run dev
```

Le site sera accessible sur `http://localhost:5173`

## Structure du projet

Le site repart d'une page blanche : la mise en page est à reconstruire.
Les textes et images de l'ancien site sont rangés dans `content/`
(voir [content/README.md](content/README.md)).

```
portfolio-anthonin/
├── index.html      ← Point d'entrée HTML (titre, description)
├── package.json    ← Dépendances & scripts
├── vite.config.js  ← Configuration Vite
├── public/         ← Fichiers statiques servis tels quels (favicon)
├── content/        ← Textes et images archivés de l'ancien site
│   ├── texts/      ← projets, textes d'interface, infos du site (FR + EN)
│   └── assets/     ← images des projets, portrait, CV, motif
└── src/
    ├── main.jsx    ← Initialisation React
    ├── App.jsx     ← Page (vide pour l'instant)
    └── index.css   ← Styles de base
```

## Ancien design (pour référence)

### Design Tokens

| Token        | Valeur    | Usage                    |
|-------------|-----------|--------------------------|
| accent      | `#1A4B5C` | Bleu pétrole — couleur principale |
| accentLight | `#E8F1F4` | Fond clair accent        |
| bg          | `#FAFAF8` | Fond de page             |
| text        | `#1A1A1A` | Texte principal          |
| textMuted   | `#888888` | Texte secondaire         |

### Typographie

- **Police** : Work Sans (Google Fonts)
- **Nom** : ANTHONIN (weight 200) + SAUTET (weight 700)
- **Casse** : uppercase, letter-spacing 0.07em

## Déploiement

Chaque push sur `main` déclenche le workflow GitHub Actions
(`.github/workflows`) qui construit le site et l'envoie sur OVH par FTP.
Travailler sur une autre branche tant que la refonte n'est pas prête.

## Modifier le contenu

Les textes sont dans `content/texts/` et les images dans `content/assets/`.
