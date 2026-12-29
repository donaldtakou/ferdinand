(function () {
  const V = window.VEHICULES;
  const C = window.CONFIG;
  AL.monter("accueil");

  const $ = (id) => document.getElementById(id);
  const msgDevis = "Bonjour " + C.entreprise.nom + ", je souhaite un devis pour importer un véhicule.";
  $("heros-wa").href = AL.lienWhatsApp(msgDevis);
  $("cta-wa").href = AL.lienWhatsApp(msgDevis);
  $("cta-wa").innerHTML = AL.ICONES.whatsapp + "<span>Écrire sur WhatsApp</span>";

  /* Chiffres */
  $("stat-total").textContent = AL.fmt(V.length);
  $("stat-pays").textContent = C.pays.length;
  $("stat-abonnes").textContent = C.entreprise.abonnes;

  /* Recherche : marques et modèles */
  const marques = {};
  V.forEach((v) => {
    marques[v.marque] = marques[v.marque] || {};
    marques[v.marque][v.modele] = (marques[v.marque][v.modele] || 0) + 1;
  });
  const selCategorie = $("r-categorie"), selMarque = $("r-marque"), selModele = $("r-modele");
  C.categories
    .filter((c) => V.some((v) => v.categorie === c.nom))
    .forEach((c) => selCategorie.add(new Option(c.nom, c.nom)));
  Object.keys(marques).sort().forEach((m) => selMarque.add(new Option(m, m)));
  function majModeles() {
    const m = selMarque.value;
    selModele.length = 1;
    const liste = {};
    Object.keys(marques).filter((x) => !m || x === m).forEach((x) => Object.assign(liste, marques[x]));
    Object.keys(liste).filter((x) => x !== "Autre").sort().forEach((x) => selModele.add(new Option(x, x)));
  }
  selMarque.addEventListener("change", majModeles);
  majModeles();
  $("recherche").addEventListener("submit", (e) => {
    // retire les champs vides de l'URL
    [...e.target.elements].forEach((el) => { if (el.name && !el.value) el.disabled = true; });
    setTimeout(() => [...e.target.elements].forEach((el) => (el.disabled = false)));
  });

  /* Navigation par catégorie : compte réel et photo d'un véhicule de la catégorie */
  const vignette = (liste) => {
    const v = liste.find((x) => x.photos && x.photos.length && x.prixFCFA) || liste.find((x) => x.photos && x.photos.length);
    return v ? AL.photo(v) : "";
  };
  $("categories-liste").innerHTML = C.categories
    .map((c) => ({ c, liste: V.filter((v) => v.categorie === c.nom) }))
    // Une catégorie trop marginale n'a pas sa place en page d'accueil : elle reste
    // accessible par le filtre du catalogue.
    .filter(({ liste }) => liste.length >= 5)
    .map(({ c, liste }) => {
      const img = vignette(liste);
      return (
        '<a class="categorie" href="catalogue.html?categorie=' + encodeURIComponent(c.nom) + '">' +
        '<span class="categorie-img">' +
        (img ? '<img src="' + img + '" alt="" loading="lazy" onerror="this.remove()">' : "") +
        "</span>" +
        '<span class="categorie-texte"><strong>' + c.nom + "</strong>" +
        "<small>" + c.texte + "</small>" +
        '<em>' + AL.fmt(liste.length) + " véhicules</em></span></a>"
      );
    })
    .join("");

  const photoVehicule = V.find((v) => v.photos && v.photos.length);
  const pieceListe = window.PIECES || [];
  const photoMoteur = pieceListe.find((p) => p.photos && p.photos.length);
  const imageVehicule = photoVehicule ? AL.photo(photoVehicule) : "assets/img/hero-depot-800.webp";
  const imagePiece = photoMoteur ? AL.photoPiece(photoMoteur) : "assets/img/partenaire-chine.webp";
  const complements = [
    ["Véhicules utilitaires", "Pick-up, minibus et solutions pour les professionnels.", "/catalogue.html?categorie=Pick-up", imageVehicule],
    ["Camions", "Recherche de camions et véhicules de transport sur demande.", "/camions", imageVehicule],
    ["Pièces détachées", "Moteurs et pièces compatibles, disponibles sur demande.", "/pieces.html", imagePiece],
  ];
  $("categories-liste").insertAdjacentHTML("beforeend", complements.map(([nom,texte,lien,img]) =>
    '<a class="categorie" href="' + lien + '"><span class="categorie-img"><img src="' + img + '" alt="" loading="lazy" onerror="this.remove()"></span><span class="categorie-texte"><strong>' + nom + "</strong><small>" + texte + '</small><em>Découvrir la catégorie</em></span></a>'
  ).join(""));

  /* Sélection : les véhicules les plus demandés à l'import, un seul exemplaire par modèle
     pour que la vitrine reste variée. L'ordre vient de la priorité commerciale, donc un
     nouveau modèle entre automatiquement dans la sélection sans liste à tenir à jour. */
  const CARTES = 8;
  const selection = V.filter((v) => v.photos && v.photos.length).slice(0, CARTES);

  $("selection").innerHTML = selection.map((v) => AL.carte(v)).join("");

  /* Pièces détachées : nombre réel de moteurs et une photo. Tout ce qui parle des moteurs
     disparaît si leur catalogue est vide. */
  const P = window.PIECES || [];
  const vitrineVehicule = selection[0] || V.find((v) => v.photos.length);
  if (vitrineVehicule) $("univers-img-vehicules").innerHTML = '<img src="' + AL.photo(vitrineVehicule) + '" alt="" loading="lazy" onerror="this.remove()">';
  $("univers-nb-vehicules").textContent = AL.fmt(V.length);
  if (!P.length) {
    $("stat-moteurs").closest("div").remove();
    document.querySelector(".univers-carte[href='pieces.html']").remove();
    document.querySelector(".onglets-recherche").remove();
    $("recherche-moteur").remove();
  } else {
    const nbMoteurs = P.filter(AL.estMoteur).length;
    $("stat-moteurs").textContent = AL.fmt(nbMoteurs);
    $("univers-nb-moteurs").textContent = AL.fmt(nbMoteurs);
    const vedette = P.find((x) => x.marque === "Toyota" && x.photos.length >= 4) || P[0];
    $("univers-img-moteurs").innerHTML = '<img src="' + AL.photoPiece(vedette) + '" alt="" loading="lazy" onerror="this.remove()">';

    // Onglets de la recherche : « un véhicule » ou « un moteur ».
    const selMarqueMoteur = $("r-marque-moteur");
    [...new Set(P.map((x) => x.marque))].sort().forEach((m) => selMarqueMoteur.add(new Option(m, m)));
    const onglets = document.querySelectorAll(".onglets-recherche [data-onglet]");
    onglets.forEach((b) => b.addEventListener("click", () => {
      onglets.forEach((o) => {
        const actif = o === b;
        o.setAttribute("aria-selected", actif);
        $(o.dataset.onglet).hidden = !actif;
      });
    }));
    $("recherche-moteur").addEventListener("submit", (e) => {
      [...e.target.elements].forEach((el) => { if (el.name && !el.value) el.disabled = true; });
      setTimeout(() => [...e.target.elements].forEach((el) => (el.disabled = false)));
    });
  }

  /* Documents officiels ----------------------------------------------------------------
     Chaque entrée de CONFIG.certificats attend un fichier dans assets/img/certificats/.
     Les extensions sont essayées l'une après l'autre : tant qu'aucune ne répond, le cadre
     reste sur « document à venir ». Déposer le fichier suffit donc à le publier. */
  const DOSSIER = "assets/img/certificats/";
  const FORMATS = [".jpg", ".jpeg", ".png", ".webp"];

  function remplirCadre(cadre, base) {
    let i = 0;
    const img = new Image();
    img.alt = "";
    img.decoding = "async";
    const essayer = () => { if (i < FORMATS.length) img.src = DOSSIER + base + FORMATS[i++]; };
    img.onerror = essayer;
    // Le document est affiché en fond de cadre, sans agrandissement : voir « Photos protégées ».
    img.onload = () => {
      const vue = cadre.querySelector(".certificat-vue");
      vue.classList.add("protege");
      vue.insertAdjacentHTML("beforeend", '<span class="protege-image" style="background-image:url(\'' + img.src + '\')"></span>');
      cadre.classList.add("certificat-rempli");
    };
    essayer();
  }

  const liste = $("documents-liste");
  liste.innerHTML = (C.certificats || [])
    .map((c) =>
      '<figure class="certificat" data-fichier="' + c.fichier + '">' +
      '<div class="certificat-vue"><span class="certificat-attente">' + AL.ICONES.document +
      "<span>Document à venir</span></span></div>" +
      '<figcaption><span class="certificat-nom">' + c.titre + "</span>" +
      '<span class="certificat-detail">' + c.detail + "</span></figcaption></figure>")
    .join("");
  liste.querySelectorAll(".certificat").forEach((cadre) => remplirCadre(cadre, cadre.dataset.fichier));

  /* Photos protégées ---------------------------------------------------------------------
     Aucun navigateur ne permet d'interdire vraiment une capture d'écran : on rend seulement
     la copie difficile. Pas de menu « Enregistrer », pas de glisser-déposer, pas de zoom au
     pincement ni à la molette sur ces photos, et flou dès que la page perd le focus (outil
     Capture d'écran de Windows, changement d'application) ou que la touche Impr. écran est pressée. */
  const surPhoto = (e) => e.target.closest && e.target.closest(".protege");
  ["contextmenu", "dragstart", "selectstart"].forEach((t) =>
    document.addEventListener(t, (e) => { if (surPhoto(e)) e.preventDefault(); }));
  document.addEventListener("wheel", (e) => { if (e.ctrlKey && surPhoto(e)) e.preventDefault(); }, { passive: false });
  document.addEventListener("touchstart", (e) => { if (e.touches.length > 1 && surPhoto(e)) e.preventDefault(); }, { passive: false });
  document.addEventListener("gesturestart", (e) => { if (surPhoto(e)) e.preventDefault(); });

  const masquer = (oui) => document.body.classList.toggle("ecran-masque", oui);
  let delai;
  window.addEventListener("blur", () => masquer(true));
  window.addEventListener("focus", () => masquer(false));
  document.addEventListener("visibilitychange", () => masquer(document.hidden));
  document.addEventListener("keydown", (e) => {
    if (e.key === "PrintScreen" || (e.metaKey && e.shiftKey) || (e.ctrlKey && /^[sp]$/i.test(e.key))) {
      if (e.ctrlKey) e.preventDefault();
      masquer(true);
      clearTimeout(delai);
      delai = setTimeout(() => masquer(!document.hasFocus()), 1500);
    }
  });
  document.addEventListener("keyup", (e) => {
    if (e.key !== "PrintScreen") return;
    masquer(true);
    try { navigator.clipboard.writeText(""); } catch (_) {}
    clearTimeout(delai);
    delai = setTimeout(() => masquer(false), 1500);
  });

  $("documents-wa").href = AL.lienWhatsApp(
    "Bonjour " + C.entreprise.nom + ", pouvez-vous m'envoyer vos documents d'entreprise ?");
})();
