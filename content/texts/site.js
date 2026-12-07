/* ─── Contenu général du site (hors projets) ───
   Extrait de l'ancien site (src/data/constants.js, LegalPage.jsx,
   About.jsx, App.jsx et index.html) avant la refonte. */

/* Liens */
export const CV_URL = "/cv-anthonin-sautet.pdf";
export const LINKEDIN_URL = "https://www.linkedin.com/in/anthonin-sautet/";

/* Métadonnées (index.html) */
export const META = {
  title: "Anthonin Sautet — Product Designer",
  description:
    "Portfolio d'Anthonin Sautet, Product Designer — Interfaces, design systems & recherche utilisateur.",
};

/* Titres d'onglet par page (App.jsx) */
export const PAGE_TITLES = {
  fr: { home: "Anthonin Sautet", about: "À propos | Anthonin Sautet", legal: "Mentions légales | Anthonin Sautet", project: "{title} | Anthonin Sautet" },
  en: { home: "Anthonin Sautet", about: "About | Anthonin Sautet", legal: "Legal notice | Anthonin Sautet", project: "{title} | Anthonin Sautet" },
};

/* Polices utilisées (Google Fonts) */
export const FONTS = ["Work Sans (100–900)", "Lora (400–500, italique)"];

/* Couleurs associées à chaque projet (dégradés des cartes) */
export const PROJECT_COLORS = {
  "le-design-lab": { from: "#052E2B", to: "#1F6660" },
  cetelem:         { from: "#052E2B", to: "#1F6660" },
  ypo:             { from: "#0A0B1E", to: "#3B2D8A" },
  apec:          { from: "#1A4B5C", to: "#2D7D9A" },
  autossimo:     { from: "#7A3B1E", to: "#C4714A" },
  npc:           { from: "#1E5C3B", to: "#4A9B6F" },
  cerfal:        { from: "#3D2B6B", to: "#7B5EA7" },
  globedreamers: { from: "#6B2B2B", to: "#C4655A" },
};

/* Outils (slug = nom de l'icône sur simpleicons.org) */
export const TOOLS = [
  { name: "Figma",        slug: "figma" },
  { name: "Illustrator",  slug: "adobeillustrator" },
  { name: "Photoshop",    slug: "adobephotoshop" },
  { name: "ChatGPT",      slug: "openai" },
  { name: "Claude",       slug: "anthropic" },
  { name: "ProtoPie",     slug: "protopie" },
];

/* Page « À propos » : portrait */
export const PORTRAIT = { src: "/mask-group.png", alt: "Anthonin Sautet" };

/* Page « À propos » : galerie photo.
   ⚠ Ces fichiers étaient servis depuis /gallery/ mais n'ont jamais été
   ajoutés au dépôt Git : il faudra les remettre dans content/assets/gallery/. */
export const GALLERY_PHOTOS = [
  "20211024_155426.jpg","20220103_133041.jpg","20220104_165247.jpg","20220110_122444.jpg",
  "20220306_131327.jpg","20220308_094943.jpg","20220322_143231.jpg","20250606_111202.jpg",
  "DSC_0008.jpg","DSC_0025.jpg","DSC_0030.jpg","DSC_0035.jpg","DSC_0045.jpg","DSC_0045_1.jpg",
  "DSC_0046_1 (1).jpg","DSC_0055_1.jpg","DSC_0058-1.jpg","DSC_0063.jpg","DSC_0075.jpg",
  "DSC_0075_1.jpg","DSC_0091.jpg","DSC_0099.jpg","DSC_0103.jpg","DSC_0104.jpg","DSC_0124.jpg",
  "DSC_0131.jpg","DSC_0132.jpg","DSC_0138 (1).jpg","DSC_0170-1.jpg","DSC_0170.jpg",
  "DSC_0177.jpg","DSC_0180.jpg","DSC_0181 (1).jpg","DSC_0185.jpg","DSC_0189.jpg",
  "DSC_0201.jpg","DSC_0205.jpg","DSC_0217_1.jpg","DSC_0219.jpg","DSC_0227.jpg","DSC_0233.jpg",
  "DSC_0250.jpg","DSC_0254.jpg","DSC_0266.jpg","DSC_0268 (1).jpg","DSC_0271.jpg","DSC_0276.jpg",
  "DSC_0278.jpg","DSC_0285.jpg","DSC_0313_1.jpg","DSC_0320.jpg","DSC_0326.jpg","DSC_0329.jpg",
  "DSC_0331_1.jpg","DSC_0367.jpg","DSC_0399_1.jpg","DSC_0401.jpg","DSC_0411_1.jpg",
  "DSC_0433.jpg","DSC_0441.jpg","DSC_0454.jpg","DSC_0455.jpg","DSC_0483.jpg","DSC_0487.jpg",
  "DSC_0493.jpg","DSC_0495.jpg","DSC_0498.jpg","DSC_0510.jpg","DSC_0512.jpg","DSC_0525.jpg",
  "DSC_0544_1.jpg","DSC_0556.jpg","DSC_0562-1.jpg","DSC_0567.jpg","DSC_0574.jpg",
  "DSC_0576 (1).jpg","DSC_0579.jpg","DSC_0599.jpg","DSC_0601_1.jpg","DSC_0618_1.jpg",
  "DSC_0623.jpg","DSC_0626.jpg","DSC_0630_1.jpg","DSC_0634-1.jpg","DSC_0638_1.jpg",
  "DSC_0643.jpg","DSC_0665-1.jpg","DSC_0681.jpg","DSC_0687-1.jpg","DSC_0687.jpg",
  "DSC_06877.jpg","DSC_0698 (1).jpg","DSC_0700.jpg","DSC_0716.jpg","DSC_0720.jpg",
  "DSC_0732.jpg","DSC_0733-1.jpg","DSC_0741.jpg","DSC_0750.jpg","DSC_0753.jpg",
  "DSC_0764-1.jpg","DSC_0765-1.jpg","DSC_0771.jpg","DSC_0788.jpg","DSC_0854.jpg",
  "DSC_0868.jpg","DSC_0878.jpg","DSC_0954.jpg","DSC_0955-1.jpg","DSC_1002-1.jpg",
  "DSC_1044.jpg","DSC_1099.jpg","DSC_1108.jpg","DSC_1265.jpg","DSC_1496.jpg","DSC_1552.jpg",
  "DSC_1560.jpg","DSC_1692.jpg","DSC_1710.jpg","DSC_1790.jpg","DSC_2076.jpg","DSC_2237.jpg",
  "DSC_2252.jpg","DSC_2279-1.jpg","IMG-20250531-WA0039.jpg","IMG-20250608-WA0053.jpg",
  "IMG-20250608-WA0059.jpg","P6120331.jpg","P6120346.jpg",
  "PXL_20250610_021034550.RAW-02.ORIGINAL.jpg","PXL_20250610_021646709.RAW-01.COVER.jpg",
  "PXL_20250610_030416310.RAW-02.ORIGINAL.jpg","PXL_20250610_031350299.LONG_EXPOSURE-01.COVER.jpg",
];

/* Mentions légales (LegalPage.jsx) */
export const LEGAL = {
  fr: {
    label: "Informations",
    title: "Mentions légales",
    sections: [
      {
        title: "Éditeur du site",
        body: [
          "Anthonin Sautet",
          "Portfolio personnel",
          "Paris, France",
          "Contact via LinkedIn",
        ],
      },
      {
        title: "Hébergement",
        body: [
          "Le site est hébergé par OVH.",
        ],
      },
      {
        title: "Propriété intellectuelle",
        body: [
          "L'ensemble des contenus présents sur ce site, sauf mention contraire, est la propriété d'Anthonin Sautet.",
          "Toute reproduction, représentation ou diffusion, même partielle, sans autorisation préalable est interdite.",
        ],
      },
      {
        title: "Données personnelles",
        body: [
          "Ce site ne collecte pas de données personnelles à des fins commerciales.",
          "En cas de prise de contact via une plateforme externe, les données transmises le sont uniquement dans le cadre de cet échange.",
        ],
      },
    ],
  },
  en: {
    label: "Information",
    title: "Legal notice",
    sections: [
      {
        title: "Site owner",
        body: [
          "Anthonin Sautet",
          "Personal portfolio",
          "Paris, France",
          "Contact via LinkedIn",
        ],
      },
      {
        title: "Hosting",
        body: [
          "This website is hosted by OVH.",
        ],
      },
      {
        title: "Intellectual property",
        body: [
          "Unless otherwise stated, all content on this website is the property of Anthonin Sautet.",
          "Any reproduction, representation or distribution, even partial, without prior permission is prohibited.",
        ],
      },
      {
        title: "Personal data",
        body: [
          "This website does not collect personal data for commercial purposes.",
          "If contact is made through an external platform, the transmitted data is used solely within the scope of that exchange.",
        ],
      },
    ],
  },
};
