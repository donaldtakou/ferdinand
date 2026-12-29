/* ============================================================
   CONFIGURATION DU SITE — c'est le seul fichier à modifier
   pour changer les coordonnées, les tarifs et les pays.
   ============================================================ */
window.CONFIG = {
  entreprise: {
    nom: "Ferdinand Logistique",
    nomComplet: "Ferdinand Logistique Co., Ltd.",
    slogan: "Véhicules, pièces automobiles et accompagnement logistique",
    logoTitre: "Ferdinand Logistique",
    logoSous: "Afrique francophone",
    whatsapp: "33757751459",             // sans le + ni espaces
    whatsappAffiche: "+33 7 57 75 14 59",
    phone: "+33757751459",
    facebook: "https://www.facebook.com/share/1dD1CCd6sx/?mibextid=wwXIfr",
    instagram: "",
    tiktok: "",
    email: "contact@ferdinand-losgistique.com",
    adresse: "",
  },

  // Pages pays, produites par outils/pays.py. Elles sont listees ici pour que le pied
  // de page y renvoie : une page vers laquelle aucun lien ne pointe n'est pas exploree
  // par Google, quand bien meme elle figure dans le sitemap.
  paysPages: [
    { nom: "Sénégal", lien: "/importer-une-voiture-au-senegal" },
    { nom: "Côte d'Ivoire", lien: "/importer-une-voiture-en-cote-d-ivoire" },
    { nom: "Mali", lien: "/importer-une-voiture-au-mali" },
    { nom: "Burkina Faso", lien: "/importer-une-voiture-au-burkina-faso" },
    { nom: "Bénin", lien: "/importer-une-voiture-au-benin" },
    { nom: "Togo", lien: "/importer-une-voiture-au-togo" },
    { nom: "Niger", lien: "/importer-une-voiture-au-niger" },
    { nom: "Guinée-Bissau", lien: "/importer-une-voiture-en-guinee-bissau" },
    { nom: "Cameroun", lien: "/importer-une-voiture-au-cameroun" },
    { nom: "Gabon", lien: "/importer-une-voiture-au-gabon" },
    { nom: "Congo", lien: "/importer-une-voiture-au-congo" },
    { nom: "Tchad", lien: "/importer-une-voiture-au-tchad" },
    { nom: "Centrafrique", lien: "/importer-une-voiture-en-centrafrique" },
    { nom: "Guinée équatoriale", lien: "/importer-une-voiture-en-guinee-equatoriale" },
  ],

  // Photos hébergées sur Cloudflare R2 : <adresse>/<dossier du véhicule>/01.webp …
  // Converties par outils/preparer_photos_web.py, envoyées avec rclone depuis « photos/ »,
  // qui reste en local et hors du dépôt (1,7 Go, 28 865 fichiers).
  dossierImages: "https://pub-6151c498d0a04547b9867d16c670bc10.r2.dev/",

  // Catégories d'usage, dans l'ordre d'affichage. Les mêmes libellés sont écrits dans
  // data/vehicules.js par outils/categories.py : ne pas les modifier d'un seul côté.
  // L'ordre de cette liste est celui des tuiles de l'accueil : du plus demandé au moins demandé.
  categories: [
    { nom: "4×4 et SUV", texte: "Land Cruiser, Prado, Classe G, GLE…" },
    { nom: "Pick-up", texte: "Hilux, Tundra, Tacoma" },
    { nom: "Monospaces et minibus", texte: "Classe V, Hiace, Sprinter, Coaster…" },
    { nom: "Berlines et citadines", texte: "Corolla, Camry, Classe C, CLA…" },
    { nom: "Sportives et luxe", texte: "AMG GT, Supra, AMG One" },
    { nom: "Autres véhicules", texte: "Le reste du stock" },
  ],

  // Priorité commerciale : gouverne l'ordre par défaut du catalogue et la sélection de
  // l'accueil. Un véhicule ajouté plus tard est classé automatiquement d'après sa marque
  // et sa catégorie — il n'y a pas de liste de modèles à tenir à jour.
  // Note = marque + catégorie, plus un point pour les véhicules familiaux (7 places et plus).
  // ------------------------------------------------------------------------------------
  // Ordre d'affichage du catalogue. La logique est commerciale, pas esthétique :
  // accessibilité, puis demande, puis utilité, puis premium, puis luxe. Un client qui
  // ouvre le catalogue doit tomber d'abord sur des voitures qu'il peut réellement acheter.
  //
  // Un modèle absent de ces listes est traité comme un véhicule courant (rang « reste ») :
  // les SUV, 4×4, pick-up et grandes familiales des marques répandues. Ajouter un modèle
  // ici suffit à le reclasser, sans toucher aux données des véhicules.
  // ------------------------------------------------------------------------------------
  priorites: {
    // Rang 1 — les plus accessibles et les plus demandés. L'ordre de cette liste est celui
    // des priorités : Yaris avant Corolla, Corolla avant Avensis, etc.
    accessibles: [
      "Yaris", "Corolla", "Avensis", "Vitz", "Vios", "Axio", "Premio", "Allion", "Camry", "RAV4",
    ],

    // Rang 2 — compactes, familiales et utilitaires populaires, toutes marques répandues.
    populaires: [
      "Corolla Cross", "Aqua", "Passo", "Sienta", "Wish", "Noah", "Probox", "Fielder",
      "Avanza", "Innova", "Raize", "Urban Cruiser", "Prius", "C-HR", "Rush", "Avalon",
      "Sunny", "Swift", "Baleno", "Alto", "Picanto", "Rio", "Cerato", "Accent", "Elantra",
      "Grand i10", "Attrage", "Civic", "3", "Kicks", "Creta", "Seltos",
    ],

    // Rang 4 — marques premium, après les 4×4 et utilitaires des marques courantes.
    marquesPremium: ["Mercedes-Benz", "BMW", "Lexus", "Audi"],

    // Rang 5 — très haut de gamme, rare ou de luxe : en fin de catalogue.
    luxe: ["Classe G", "Classe S", "GLS", "Brabus", "EQ", "AMG GT", "AMG One", "LX600", "LX570"],

    // Notes attribuées à chaque rang. Plus la note est haute, plus le véhicule remonte.
    notes: { accessibles: 100, populaires: 80, courants: 60, premium: 40, luxe: 10 },
  },

  // Documents officiels de l'entreprise.
  // Pour en publier un : déposer le fichier dans assets/img/certificats/ sous le nom
  // indiqué par « fichier », suivi de .jpg, .png ou .webp. Rien d'autre à modifier :
  // tant que le fichier est absent, le cadre affiche « document à venir » ; dès qu'il
  // est déposé, il s'affiche. Pour en prévoir un second, ajouter une ligne ici.
  certificats: [],

  // Modalités de paiement à définir avec l'entreprise avant toute publication.

  // Les prix affichés viennent de data/prix.csv, la grille commerciale de l'entreprise :
  // aucun taux de change ni arrondi n'est appliqué par le site.

  // Pays proposés au client (message WhatsApp + liste des destinations).
  pays: [
    "Afrique du Sud", "Algérie", "Angola", "Bénin", "Botswana", "Burkina Faso", "Burundi",
    "Cameroun", "Cap-Vert", "Centrafrique", "Comores", "Congo", "Côte d'Ivoire", "Djibouti",
    "Égypte", "Érythrée", "Eswatini", "Éthiopie", "Gabon", "Gambie", "Ghana", "Guinée",
    "Guinée équatoriale", "Guinée-Bissau", "Kenya", "Lesotho", "Liberia", "Libye",
    "Madagascar", "Malawi", "Mali", "Maroc", "Maurice", "Mauritanie", "Mozambique",
    "Namibie", "Niger", "Nigeria", "Ouganda", "RD Congo", "Rwanda", "São Tomé-et-Principe",
    "Sénégal", "Seychelles", "Sierra Leone", "Somalie", "Soudan", "Soudan du Sud",
    "Tanzanie", "Tchad", "Togo", "Tunisie", "Zambie", "Zimbabwe",
  ],
};
