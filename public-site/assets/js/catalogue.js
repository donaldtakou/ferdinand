(function () {
  const V = window.VEHICULES;
  const C = window.CONFIG;
  const PAR_PAGE = 24;
  AL.monter("catalogue");

  const $ = (id) => document.getElementById(id);
  const form = $("form-filtres");
  const selCategorie = $("f-categorie"), selMarque = $("f-marque"), selModele = $("f-modele");
  let page = 1;

  /* Options des listes */
  const compter = (cle, filtre) => {
    const c = {};
    V.filter(filtre || (() => true)).forEach((v) => { c[v[cle]] = (c[v[cle]] || 0) + 1; });
    return c;
  };
  const parCategorie = compter("categorie");
  C.categories.filter((c) => parCategorie[c.nom]).forEach((c) =>
    selCategorie.add(new Option(c.nom + " (" + parCategorie[c.nom] + ")", c.nom)));
  [...new Set(V.map((v) => v.marque))].sort().forEach((m) => selMarque.add(new Option(m, m)));
  const annees = [...new Set(V.map((v) => v.annee).filter(Boolean))].sort((a, b) => b - a);
  annees.forEach((a) => { $("f-anneeMin").add(new Option(a, a)); $("f-anneeMax").add(new Option(a, a)); });
  [...new Set(V.map((v) => v.carburant).filter(Boolean))].sort().forEach((fuel) => $("f-carburant").add(new Option(fuel, fuel)));
  [...new Set(V.map((v) => v.origine).filter(Boolean))].sort().forEach((origin) => $("f-origine").add(new Option(origin, origin)));

  function majModeles() {
    const m = selMarque.value, cat = selCategorie.value, courant = selModele.value;
    selModele.length = 1;
    const compte = {};
    V.filter((v) => (!m || v.marque === m) && (!cat || v.categorie === cat))
      .forEach((v) => { if (v.modele !== "Autre") compte[v.modele] = (compte[v.modele] || 0) + 1; });
    Object.keys(compte).sort().forEach((x) => selModele.add(new Option(x + " (" + compte[x] + ")", x)));
    selModele.value = compte[courant] ? courant : "";
  }

  /* Lecture / écriture des filtres dans l'URL */
  function depuisURL() {
    const p = new URLSearchParams(location.search);
    if (p.get("categorie")) selCategorie.value = p.get("categorie");
    if (p.get("marque")) selMarque.value = p.get("marque");
    majModeles();
    for (const [cle, val] of p) {
      const champs = form.elements[cle];
      if (!champs || cle === "marque" || cle === "categorie") continue;
      if (champs instanceof RadioNodeList) [...champs].forEach((c) => (c.checked = c.value === val));
      else if (champs.type === "checkbox") champs.checked = true;
      else champs.value = val;
    }
    if (p.get("tri")) $("tri").value = p.get("tri");
    page = Math.max(1, parseInt(p.get("page"), 10) || 1);
  }
  function versURL() {
    const p = new URLSearchParams();
    const f = new FormData(form);
    for (const [cle, val] of f) if (val) p.set(cle, val);
    if ($("tri").value !== "pertinence") p.set("tri", $("tri").value);
    if (page > 1) p.set("page", page);
    const qs = p.toString();
    history.replaceState(null, "", qs ? "?" + qs : location.pathname);
  }

  /* Filtrage */
  function normaliser(s) {
    return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, "");
  }
  function filtrer() {
    const f = Object.fromEntries(new FormData(form));
    const mots = (f.q || "").toLowerCase().split(/\s+/).filter(Boolean).map(normaliser);
    return V.filter((v) => {
      if (f.categorie && v.categorie !== f.categorie) return false;
      if (f.marque && v.marque !== f.marque) return false;
      if (f.modele && v.modele !== f.modele) return false;
      if (f.etat && v.etat !== f.etat) return false;
      if (f.boite && v.boite !== f.boite) return false;
      if (f.anneeMin && v.annee < +f.anneeMin) return false;
      if (f.anneeMax && v.annee > +f.anneeMax) return false;
      if (f.kmMax && v.km > +f.kmMax) return false;
      if (f.carburant && normaliser(v.carburant || "") !== normaliser(f.carburant)) return false;
      if (f.origine && normaliser(v.origine || "") !== normaliser(f.origine)) return false;
      if (f.avecPrix && !v.prixFCFA) return false;
      if (f.prixMin || f.prixMax) { const p = AL.prixFCFA(v); if (!p || (f.prixMin && p < +f.prixMin) || (f.prixMax && p > +f.prixMax)) return false; }
      if (mots.length) {
        const texte = normaliser(v.marque + v.modele + v.nom + v.annee + v.ref);
        if (!mots.every((m) => texte.includes(m))) return false;
      }
      return true;
    });
  }
  function trier(liste) {
    const t = $("tri").value;
    // L'ordre par défaut ne se résume pas à une comparaison deux à deux : il alterne les
    // modèles à l'intérieur de chaque rang, donc il se calcule sur la liste entière.
    if (t === "pertinence") return AL.ordonner(liste);
    const prix = (v) => v.prixFCFA || Infinity;
    const cmp = {
      "prix-asc": (a, b) => prix(a) - prix(b),
      "prix-desc": (a, b) => (b.prixFCFA || 0) - (a.prixFCFA || 0),
      "annee-desc": (a, b) => (b.annee || 0) - (a.annee || 0),
      "date-desc": (a, b) => (Date.parse(b.created_at || "") || 0) - (Date.parse(a.created_at || "") || 0) || (b.id || 0) - (a.id || 0),
      "km-asc": (a, b) => a.km - b.km,
    }[t];
    return liste.slice().sort(cmp);
  }

  /* Affichage */
  function afficher() {
    const liste = trier(filtrer());
    const pages = Math.max(1, Math.ceil(liste.length / PAR_PAGE));
    page = Math.min(page, pages);

    const m = selMarque.value, mod = selModele.value, cat = selCategorie.value;
    $("titre-page").textContent = mod
      ? (m ? m + " " : "") + mod
      : m ? (cat ? m + " — " + cat : m) : cat || "Tous nos véhicules";
    document.title = $("titre-page").textContent + " — " + C.entreprise.nom;
    $("nb-resultats").textContent = AL.fmt(liste.length);

    if (!liste.length) {
      $("resultats").innerHTML =
        '<div class="vide" style="grid-column:1/-1"><h3>Aucun véhicule ne correspond</h3><p>Élargissez vos critères, ou demandez-nous de chercher ce véhicule pour vous.</p>' +
        '<a class="btn btn-wa" target="_blank" rel="noopener" href="' + AL.lienWhatsApp("Bonjour, je cherche un véhicule : " + ($("titre-page").textContent)) + '">' + AL.ICONES.whatsapp + "<span>Nous le trouver</span></a></div>";
    } else {
      $("resultats").innerHTML = liste.slice((page - 1) * PAR_PAGE, page * PAR_PAGE).map((v) => AL.carte(v)).join("");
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
      if (n - prec > 1) html += '<button disabled>…</button>';
      html += '<button data-p="' + n + '"' + (n === page ? ' aria-current="page"' : "") + ">" + n + "</button>";
      prec = n;
    });
    html += '<button data-p="' + (page + 1) + '"' + (page === pages ? " disabled" : "") + ' aria-label="Page suivante">›</button>';
    nav.innerHTML = html;
  }

  /* Événements */
  $("pagination").addEventListener("click", (e) => {
    const p = e.target.closest("button[data-p]");
    if (!p || p.disabled) return;
    page = +p.dataset.p;
    afficher();
    window.scrollTo({ top: $("resultats").getBoundingClientRect().top + scrollY - 140, behavior: "smooth" });
  });
  selMarque.addEventListener("change", majModeles);
  selCategorie.addEventListener("change", majModeles);

  /* ---------- Recherche en haut de page ----------
     Le champ est hors du formulaire des filtres : il lui est rattaché par l'attribut
     « form », donc FormData le récupère, mais ses événements ne remontent pas jusqu'au
     formulaire — il faut donc l'écouter directement. */
  const recherche = $("q");
  const effacer = $("effacer-recherche");
  let minuteurRecherche;

  function majEffacer() {
    effacer.hidden = !recherche.value;
  }
  function relancer(immediat) {
    clearTimeout(minuteurRecherche);
    minuteurRecherche = setTimeout(() => { page = 1; afficher(); }, immediat ? 0 : 220);
  }
  recherche.addEventListener("input", () => { majEffacer(); relancer(false); });
  recherche.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); recherche.blur(); relancer(true); }
  });
  effacer.addEventListener("click", () => {
    recherche.value = "";
    majEffacer();
    relancer(true);
    recherche.focus();
  });
  $("lancer-recherche").addEventListener("click", () => {
    recherche.blur();
    relancer(true);
    $("resultats").scrollIntoView({ block: "start", behavior: "smooth" });
  });

  /* Quelques recherches proposées, prises dans les modèles réellement en stock. */
  const suggestions = $("suggestions");
  const populaires = ["Hilux", "Corolla", "Land Cruiser", "Yaris", "Prado", "Patrol", "Hiace"]
    .filter((m) => V.some((v) => v.modele === m));
  suggestions.innerHTML = "Recherches fréquentes : " +
    populaires.map((m) => '<button type="button" data-q="' + m + '">' + m + "</button>").join("");
  suggestions.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-q]");
    if (!b) return;
    recherche.value = b.dataset.q;
    majEffacer();
    relancer(true);
  });
  let minuteur;
  form.addEventListener("input", (e) => {
    clearTimeout(minuteur);
    minuteur = setTimeout(() => { page = 1; afficher(); }, e.target.type === "search" ? 200 : 0);
  });
  form.addEventListener("submit", (e) => e.preventDefault());
  $("tri").addEventListener("change", () => { page = 1; afficher(); });
  $("reinitialiser").addEventListener("click", () => {
    form.reset();
    recherche.value = "";
    majEffacer();
    majModeles();
    page = 1;
    afficher();
  });
  $("ouvrir-filtres").addEventListener("click", () => $("filtres").classList.add("ouvert"));
  $("fermer-filtres").addEventListener("click", () => $("filtres").classList.remove("ouvert"));

  depuisURL();
  majEffacer();
  afficher();
})();
