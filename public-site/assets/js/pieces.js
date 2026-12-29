(function () {
  const P = window.PIECES;
  const C = window.CONFIG;
  const PAR_PAGE = 24;
  AL.monter("pieces");

  const $ = (id) => document.getElementById(id);
  const form = $("form-filtres");
  const selType = $("f-type"), selMarque = $("f-marque"), selModele = $("f-modele");
  let page = 1;

  /* ---------- Ordre « les plus demandés » ----------
     En Afrique, on remplace d'abord les moteurs des véhicules qui y roulent : Toyota avant
     tout, puis les utilitaires et grandes familiales. Les moteurs de mini-véhicules japonais
     (« kei cars ») sont rares sur le continent : ils passent en fin de liste. */
  const MARQUES = { Toyota: 30, Nissan: 20, Mitsubishi: 18, Isuzu: 16, Honda: 12, Mazda: 10, Suzuki: 8 };
  const DEMANDES = ["Hiace", "Hiace Van", "Land Cruiser", "Hilux", "Corolla", "Corolla Axio", "Corolla Fielder",
    "Noah", "Voxy", "Esquire", "Prius", "Vitz", "Yaris", "Sienta", "Camry", "Harrier", "Alphard", "Vellfire",
    "Estima", "Probox Van", "Dyna", "Townace", "Townace Van", "Liteace", "Elf", "Canter", "Forward", "Atlas",
    "Serena", "X-Trail", "Note", "NV350 Caravan", "NV200 Vanette", "Caravan", "Pajero", "Delica", "Delica D5",
    "Delica Space Gear", "Crown", "Mark X", "Wingroad", "AD", "Tiida", "Juke", "RVR", "Lancer", "Bongo"];
  const KEI = ["Dayz", "Dayz Roox", "Roox", "Moco", "eK Wagon", "eK Space", "eK Custom", "eK X", "Minicab",
    "Minicab Truck", "Clipper", "NV100 Clipper", "NT100 Clipper", "Pajero Mini", "Delica Mini", "N Box", "N-ONE",
    "N-WGN", "Wagon R", "Wagon R Stingray", "Spacia", "Alto", "Lapin", "Every", "Carry", "Hustler", "Tanto",
    "Move", "Move Custom", "Mira e:S", "Hijet", "Pixis", "Pixis Epoch", "Pixis Joy", "Pixis Space", "Pixis Van",
    "Acty", "Vamos", "Scrum", "Flair Crossover", "Flare Crossover", "Carol", "Minica", "I", "Pino", "Lucra",
    "Townbox", "Kei", "Cervo", "Sakura"];
  function note(p) {
    let n = MARQUES[p.marque] || 5;
    if (DEMANDES.indexOf(p.modele) >= 0) n += 40;
    if (KEI.indexOf(p.modele) >= 0) n -= 30;
    if (p.photos.length >= 4) n += 3;
    if (p.type !== "Moteur") n -= 60; // les caches et autres pièces passent après les moteurs
    return n;
  }
  const NOTES = new Map(P.map((p) => [p.ref, note(p)]));

  /* ---------- Listes de filtres ---------- */
  const PLURIELS = { "Moteur": "Moteurs", "Cache moteur": "Caches moteur", "Cache sous moteur": "Caches sous moteur" };
  const parType = {};
  P.forEach((p) => { parType[p.type] = (parType[p.type] || 0) + 1; });
  Object.keys(parType).sort((a, b) => parType[b] - parType[a])
    .forEach((t) => selType.add(new Option((PLURIELS[t] || t) + " (" + parType[t] + ")", t)));
  const parMarque = {};
  P.forEach((p) => { parMarque[p.marque] = (parMarque[p.marque] || 0) + 1; });
  Object.keys(parMarque).sort((a, b) => parMarque[b] - parMarque[a])
    .forEach((m) => selMarque.add(new Option(m + " (" + parMarque[m] + ")", m)));

  function majModeles() {
    const m = selMarque.value, courant = selModele.value;
    selModele.length = 1;
    const compte = {};
    P.filter((p) => p.modele && (!m || p.marque === m)).forEach((p) => { compte[p.modele] = (compte[p.modele] || 0) + 1; });
    Object.keys(compte).sort((a, b) => a.localeCompare(b, "fr")).forEach((x) => selModele.add(new Option(x + " (" + compte[x] + ")", x)));
    selModele.value = compte[courant] ? courant : "";
  }

  /* ---------- Filtres dans l'adresse ---------- */
  function depuisURL() {
    const q = new URLSearchParams(location.search);
    if (q.get("marque")) selMarque.value = q.get("marque");
    majModeles();
    for (const [cle, val] of q) {
      const champs = form.elements[cle];
      if (!champs || cle === "marque") continue;
      if (champs instanceof RadioNodeList) [...champs].forEach((c) => (c.checked = c.value === val));
      else champs.value = val;
    }
    if (q.get("tri")) $("tri").value = q.get("tri");
    page = Math.max(1, parseInt(q.get("page"), 10) || 1);
  }
  function versURL() {
    const q = new URLSearchParams();
    for (const [cle, val] of new FormData(form)) if (val) q.set(cle, val);
    if ($("tri").value !== "pertinence") q.set("tri", $("tri").value);
    if (page > 1) q.set("page", page);
    const qs = q.toString();
    history.replaceState(null, "", qs ? "?" + qs : location.pathname);
  }

  /* ---------- Filtrage ----------
     Le code moteur s'écrit de plusieurs façons (1NZ-FE, 1NZFE, 1nz fe) : la comparaison se
     fait sans tirets ni espaces, et « 1NZ » trouve aussi « 1NZ-FXE ». */
  const normaliser = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, "");
  function filtrer() {
    const f = Object.fromEntries(new FormData(form));
    const mots = (f.q || "").split(/\s+/).map(normaliser).filter(Boolean);
    return P.filter((p) => {
      if (f.type && p.type !== f.type) return false;
      if (f.marque && p.marque !== f.marque) return false;
      if (f.modele && p.modele !== f.modele) return false;
      if (f.carburant && p.carburant !== f.carburant) return false;
      if (f.transmission && p.transmission !== f.transmission) return false;
      if (f.prixMax && p.prixFCFA > +f.prixMax) return false;
      if (mots.length) {
        const texte = normaliser([p.type, p.code, p.marque, p.modele, p.annee, p.chassis, p.refConstructeur, p.ref].join(" "));
        if (!mots.every((m) => texte.includes(m))) return false;
      }
      return true;
    });
  }
  function trier(liste) {
    const t = $("tri").value;
    const cmp = {
      pertinence: (a, b) => NOTES.get(b.ref) - NOTES.get(a.ref) || a.prixFCFA - b.prixFCFA,
      "prix-asc": (a, b) => a.prixFCFA - b.prixFCFA,
      "prix-desc": (a, b) => b.prixFCFA - a.prixFCFA,
      "km-asc": (a, b) => (a.km == null ? 1e9 : a.km) - (b.km == null ? 1e9 : b.km),
      "annee-desc": (a, b) => (b.annee || 0) - (a.annee || 0),
    }[t];
    return liste.slice().sort(cmp);
  }

  /* ---------- Affichage ---------- */
  function afficher() {
    const liste = trier(filtrer());
    const pages = Math.max(1, Math.ceil(liste.length / PAR_PAGE));
    page = Math.min(page, pages);
    const m = selMarque.value, mod = selModele.value;
    const genre = selType.value ? (PLURIELS[selType.value] || selType.value) : (m || mod ? "Moteurs et pièces" : "");
    $("titre-page").textContent = mod ? genre + " " + (m ? m + " " : "") + mod
      : m ? genre + " " + m : selType.value ? genre : "Moteurs et pièces détachées";
    document.title = $("titre-page").textContent + " — " + C.entreprise.nom;
    $("nb-resultats").textContent = AL.fmt(liste.length);

    if (!liste.length) {
      const q = $("q").value.trim();
      $("resultats").innerHTML =
        '<div class="vide" style="grid-column:1/-1"><h3>Aucune pièce ne correspond</h3>' +
        "<p>Nous recevons de nouveaux moteurs chaque semaine. Envoyez-nous le code moteur ou une photo de votre carte grise : nous le cherchons pour vous au Japon.</p>" +
        '<a class="btn btn-wa" target="_blank" rel="noopener" href="' +
        AL.lienWhatsApp("Bonjour, je cherche une pièce" + (q ? " : " + q : "") + ". Pouvez-vous la trouver pour moi ?") + '">' +
        AL.ICONES.whatsapp + "<span>Nous la trouver</span></a></div>";
    } else {
      $("resultats").innerHTML = liste.slice((page - 1) * PAR_PAGE, page * PAR_PAGE).map(AL.cartePiece).join("");
    }
    pagination(pages);
    versURL();
  }

  function pagination(pages) {
    const nav = $("pagination");
    if (pages <= 1) { nav.innerHTML = ""; return; }
    const nums = new Set([1, pages, page - 1, page, page + 1].filter((n) => n >= 1 && n <= pages));
    let html = '<button data-p="' + (page - 1) + '"' + (page === 1 ? " disabled" : "") + ' aria-label="Page précédente">‹</button>';
    let prec = 0;
    [...nums].sort((a, b) => a - b).forEach((n) => {
      if (n - prec > 1) html += "<button disabled>…</button>";
      html += '<button data-p="' + n + '"' + (n === page ? ' aria-current="page"' : "") + ">" + n + "</button>";
      prec = n;
    });
    html += '<button data-p="' + (page + 1) + '"' + (page === pages ? " disabled" : "") + ' aria-label="Page suivante">›</button>';
    nav.innerHTML = html;
  }

  /* ---------- Événements ---------- */
  $("pagination").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-p]");
    if (!b || b.disabled) return;
    page = +b.dataset.p;
    afficher();
    window.scrollTo({ top: $("resultats").getBoundingClientRect().top + scrollY - 140, behavior: "smooth" });
  });
  selMarque.addEventListener("change", majModeles);

  const recherche = $("q"), effacer = $("effacer-recherche");
  let minuteurRecherche;
  const majEffacer = () => { effacer.hidden = !recherche.value; };
  function relancer(immediat) {
    clearTimeout(minuteurRecherche);
    minuteurRecherche = setTimeout(() => { page = 1; afficher(); }, immediat ? 0 : 220);
  }
  recherche.addEventListener("input", () => { majEffacer(); relancer(false); });
  recherche.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); recherche.blur(); relancer(true); }
  });
  effacer.addEventListener("click", () => { recherche.value = ""; majEffacer(); relancer(true); recherche.focus(); });
  $("lancer-recherche").addEventListener("click", () => {
    recherche.blur();
    relancer(true);
    $("resultats").scrollIntoView({ block: "start", behavior: "smooth" });
  });

  // Recherches proposées : les codes moteur les plus présents dans le stock.
  const codes = {};
  P.forEach((p) => { codes[p.code] = (codes[p.code] || 0) + NOTES.get(p.ref); });
  const suggestions = $("suggestions");
  suggestions.innerHTML = "Codes moteur fréquents : " + Object.keys(codes).sort((a, b) => codes[b] - codes[a]).slice(0, 7)
    .map((c) => '<button type="button" data-q="' + c + '">' + c + "</button>").join("");
  suggestions.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-q]");
    if (!b) return;
    recherche.value = b.dataset.q;
    majEffacer();
    relancer(true);
  });

  let minuteur;
  form.addEventListener("input", () => { clearTimeout(minuteur); minuteur = setTimeout(() => { page = 1; afficher(); }, 0); });
  form.addEventListener("submit", (e) => e.preventDefault());
  $("tri").addEventListener("change", () => { page = 1; afficher(); });
  $("reinitialiser").addEventListener("click", () => {
    form.reset(); recherche.value = ""; majEffacer(); majModeles(); page = 1; afficher();
  });
  $("ouvrir-filtres").addEventListener("click", () => $("filtres").classList.add("ouvert"));
  $("fermer-filtres").addEventListener("click", () => $("filtres").classList.remove("ouvert"));

  depuisURL();
  majEffacer();
  afficher();
})();
