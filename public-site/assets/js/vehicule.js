(function () {
  const V = window.VEHICULES;
  const C = window.CONFIG;
  AL.monter("catalogue", { sansWaFlottant: true });

  const $ = (id) => document.getElementById(id);
  let ref = window.REF || new URLSearchParams(location.search).get("ref");
  // Annonce fusionnee avec une autre : on ouvre la fiche conservee.
  if (window.FUSIONS && FUSIONS[ref]) ref = FUSIONS[ref];
  const v = V.find((x) => x.ref === ref);

  if (!v) {
    $("fiche-racine").innerHTML =
      '<div class="vide" style="margin-top:48px"><h3>Véhicule introuvable</h3><p>Ce véhicule a peut-être été vendu. Découvrez les autres véhicules disponibles.</p>' +
      '<a class="btn btn-or" href="catalogue.html">Voir le catalogue</a></div>';
    return;
  }

  // Lien de l'ancienne forme « vehicule.html?ref=… », deja partage dans des conversations :
  // on l'envoie sur la vraie adresse du vehicule, celle qui porte son titre et son prix.
  if (!window.REF) {
    location.replace(AL.lienVehicule(v));
    return;
  }

  const nom = AL.titre(v);
  const nomHtml = AL.echapper(nom);
  document.title = nom + " " + (v.annee || "") + " — " + C.entreprise.nom;
  $("fil").innerHTML =
    '<a href="/">Accueil</a> / <a href="/catalogue.html">Véhicules</a> / ' +
    (v.categorie ? '<a href="/catalogue.html?categorie=' + encodeURIComponent(v.categorie) + '">' + AL.echapper(v.categorie) + "</a> / " : "") +
    '<a href="/catalogue.html?marque=' + encodeURIComponent(v.marque) + '">' + AL.echapper(v.marque) + "</a> / " + nomHtml;

  /* ---------- Galerie ---------- */
  let idx = 0;
  const n = v.photos.length;
  const galerie = $("galerie");
  galerie.querySelector(".carte-img-vide").innerHTML = AL.ICONES.voiture;
  if (n) {
    galerie.insertAdjacentHTML("beforeend",
      '<img id="photo" src="' + AL.echapper(AL.photo(v, 0)) + '" alt="' + nomHtml + '" onerror="this.style.display=\'none\'">' +
      (n > 1 ? '<button class="galerie-nav prec" aria-label="Photo précédente">' + AL.ICONES.fleche + '</button><button class="galerie-nav suiv" aria-label="Photo suivante">' + AL.ICONES.fleche + "</button>" : "") +
      '<span class="galerie-compteur" id="compteur">1 / ' + n + "</span>" +
      '<span class="galerie-loupe" aria-hidden="true">' + AL.ICONES.loupe + " Agrandir</span>");
    $("vignettes").innerHTML = v.photos
      .map((p, i) => '<button data-i="' + i + '" aria-label="Photo ' + (i + 1) + '"' + (i === 0 ? ' aria-current="true"' : "") + '><img src="' + AL.echapper(AL.photo(v, i)) + '" alt="" loading="lazy" onerror="this.style.display=\'none\'"></button>')
      .join("");
  }
  function voir(i) {
    idx = (i + n) % n;
    const img = $("photo");
    img.style.display = "";
    img.src = AL.photo(v, idx);
    $("compteur").textContent = idx + 1 + " / " + n;
    $("vignettes").querySelectorAll("button").forEach((b, j) => b.setAttribute("aria-current", j === idx));
    const actif = $("vignettes").children[idx];
    if (actif) actif.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
  }
  const grandesPhotos = () => v.photos.map((_, j) => AL.photo(v, j));
  galerie.addEventListener("click", (e) => {
    if (e.target.closest(".prec")) return voir(idx - 1);
    if (e.target.closest(".suiv")) return voir(idx + 1);
    // Toucher la photo l'ouvre en plein écran ; la galerie suit la photo regardée.
    if (n) AL.visionneuse(grandesPhotos(), idx, voir);
  });
  $("vignettes").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    // Une vignette déjà sélectionnée s'ouvre en plein écran.
    if (+b.dataset.i === idx) AL.visionneuse(grandesPhotos(), idx, voir);
    else voir(+b.dataset.i);
  });
  document.addEventListener("keydown", (e) => {
    if (!n || e.target.tagName === "SELECT") return;
    if (document.body.classList.contains("vis-ouverte")) return; // la visionneuse gère ses touches
    if (e.key === "ArrowLeft") voir(idx - 1);
    if (e.key === "ArrowRight") voir(idx + 1);
  });
  // balayage sur mobile
  let x0 = null;
  galerie.addEventListener("touchstart", (e) => (x0 = e.touches[0].clientX), { passive: true });
  galerie.addEventListener("touchend", (e) => {
    if (x0 === null || !n) return;
    const dx = e.changedTouches[0].clientX - x0;
    if (Math.abs(dx) > 40) voir(idx + (dx < 0 ? 1 : -1));
    x0 = null;
  });

  /* ---------- Caractéristiques ---------- */
  const COULEURS = { black: "Noir", white: "Blanc", beige: "Beige", red: "Rouge", brown: "Marron", grey: "Gris", gray: "Gris", orange: "Orange", blue: "Bleu", tan: "Camel", green: "Vert", silver: "Argent", yellow: "Jaune", other: "Autre" };
  const couleur = v.interieur ? COULEURS[v.interieur.toLowerCase()] || v.interieur : null;
  const specs = [
    ["Marque", v.marque], ["Modèle", v.nom === "Autre" ? v.modele : v.nom],
    ["Catégorie", v.categorie], ["Année", v.annee],
    ["État", v.etat], ["Kilométrage", AL.fmt(v.km) + " km"], ["Boîte", v.boite],
    ["Carburant", v.carburant], ["Puissance", v.cv ? v.cv + " ch" : null],
    ["Places", v.places], ["Volant", v.volant ? "À " + v.volant.toLowerCase() : null],
    ["Couleur", v.couleur], ["Intérieur", couleur], ["Origine", v.origine], ["Référence", v.ref],
  ].filter((s) => s[1]);
  $("specs").innerHTML = specs.map((s) => "<div><dt>" + s[0] + "</dt><dd>" + AL.echapper(s[1]) + "</dd></div>").join("");

  $("description").innerHTML =
    (v.description ? "<p>" + AL.echapper(v.description).replace(/\n/g,"<br>") + "</p>" : "<p>Véhicule situé à " + AL.echapper(v.origine) + ", expédiable vers le port de votre choix. Nous confirmons sa disponibilité avant tout paiement.</p>") +
    "<p>Besoin de photos supplémentaires ou d'une vidéo avant de vous engager ? Demandez-les sur WhatsApp.</p>";

  /* ---------- Bloc prix (FCFA) ---------- */
  const prix = AL.prixFCFA(v);
  const e = AL.echeancier(v) || {};
  const options = '<option value="">Choisir…</option>' +
    C.pays.map((p) => "<option>" + p + "</option>").join("") + '<option value="Autre pays">Autre pays</option>';

  let paliersAvance = "";
  for (let a = C.avance.min; a <= C.avance.max; a += C.avance.pas) {
    paliersAvance += '<option value="' + a + '">' + AL.fcfa(a) + "</option>";
  }

  $("achat").innerHTML =
    '<div class="achat-etiquettes"><span class="etiquette ' + (v.etat === "Neuf" ? "etiquette-or" : "") + '">' + AL.echapper(v.etat) + '</span><span class="etiquette">Réf. ' + AL.echapper(v.ref) + "</span></div>" +
    "<h1>" + nomHtml + "</h1>" +
    '<div class="fiche-actions"><a class="btn btn-or" href="/devis?type=vehicle&amp;brand=' + encodeURIComponent(v.marque) + '&amp;model=' + encodeURIComponent(v.modele) + '">Demander un devis</a><button type="button" class="btn btn-clair" id="partager-vehicule">Partager</button><button type="button" class="btn btn-clair" id="favori-vehicule" aria-pressed="false">♡ Favori</button></div>' +
    '<p class="achat-sous">' + [v.annee, AL.fmt(v.km) + " km", AL.echapper(v.boite)].filter(Boolean).join(" · ") + "</p>" +
    (prix
      ? '<dl class="detail-prix">' +
        '<div class="total"><dt>Prix clé en main</dt><dd>' + AL.fcfa(prix) + "</dd></div>" +
        '<div class="versement"><dt>Avance à la commande</dt><dd>' +
        (e.camion ? AL.fcfa(e.avance) : "De " + AL.fmt(e.min) + " à " + AL.fcfa(e.max)) +
        "<small>" + (e.camion ? "Avance fixe pour un camion." : "Vous choisissez le montant dans le bon de commande.") +
        " Elle lance la prise en charge du véhicule.</small></dd></div>" +
        '<div class="versement"><dt>Solde à la livraison</dt><dd><span id="solde">' + AL.fcfa(e.solde) + "</span>" +
        "<small>Tout le reste, à régler uniquement à la remise du véhicule.</small></dd></div>" +
        "</dl>"
      : '<dl class="detail-prix"><div class="total"><dt>Prix</dt><dd style="font-size:22px">Sur demande</dd></div></dl>') +
    // Le client remplit ses coordonnées ici : elles partent sur WhatsApp avec la fiche du
    // véhicule, ce qui suffit pour enregistrer la commande et lancer la logistique.
    '<form class="commande" id="commande" novalidate>' +
    '<h2 class="commande-titre">Commander ce véhicule</h2>' +
    '<p class="commande-aide">Renseignez vos informations : elles nous sont envoyées sur WhatsApp avec les caractéristiques du véhicule.</p>' +
    (prix && !e.camion
      ? '<label><span>Montant de votre avance *</span><select name="avance" required>' + paliersAvance + "</select></label>"
      : "") +
    '<label><span>Nom &amp; prénom *</span><input name="nom" autocomplete="name" required></label>' +
    '<label><span>Téléphone / WhatsApp *</span><input name="tel" type="tel" autocomplete="tel" inputmode="tel" placeholder="+242 06 000 00 00" required></label>' +
    '<label><span>Pays de livraison *</span><select name="pays" required>' + options + "</select></label>" +
    '<div class="commande-ligne">' +
    '<label><span>Ville *</span><input name="ville" autocomplete="address-level2" required></label>' +
    '<label><span>Quartier *</span><input name="quartier" required></label>' +
    "</div>" +
    '<label><span>E-mail (facultatif)</span><input name="email" type="email" autocomplete="email"></label>' +
    '<label><span>Remarque (facultatif)</span><textarea name="remarque" rows="2" placeholder="Couleur souhaitée, question…"></textarea></label>' +
    '<p class="commande-erreur" id="commande-erreur" role="alert" hidden></p>' +
    '<button class="btn btn-wa btn-large" type="submit">' + AL.ICONES.whatsapp + "<span>Envoyer ma commande sur WhatsApp</span></button>" +
    "</form>";

  const favoriteButton = $("favori-vehicule");
  const favoriteKey = "ferdinand-favorites";
  const getFavorites = () => { try { return JSON.parse(localStorage.getItem(favoriteKey) || "[]"); } catch (_) { return []; } };
  const updateFavorite = () => {
    const favorites = getFavorites();
    const active = favorites.includes(v.urlSlug);
    favoriteButton.setAttribute("aria-pressed", String(active));
    favoriteButton.textContent = active ? "♥ Favori" : "♡ Favori";
  };
  updateFavorite();
  favoriteButton.addEventListener("click", () => {
    const favorites = getFavorites();
    const next = favorites.includes(v.urlSlug) ? favorites.filter((slug) => slug !== v.urlSlug) : [...favorites, v.urlSlug];
    try { localStorage.setItem(favoriteKey, JSON.stringify(next)); } catch (_) {}
    updateFavorite();
  });
  $("partager-vehicule").addEventListener("click", async () => {
    const share = { title: document.title, text: nom + " " + (v.annee || ""), url: location.href };
    try {
      if (navigator.share) await navigator.share(share);
      else { await navigator.clipboard.writeText(location.href); $("partager-vehicule").textContent = "Lien copié"; }
    } catch (_) {}
  });

  const form = $("commande");
  const CHAMPS = ["nom", "tel", "pays", "ville", "quartier", "email", "remarque"];
  // Les coordonnées déjà saisies sont reprises sur la fiche suivante (navigateur du client uniquement).
  let memo = {};
  try { memo = JSON.parse(localStorage.getItem("al-client") || "{}"); } catch (_) {}
  CHAMPS.forEach((c) => { if (memo[c] && c !== "remarque") form.elements[c].value = memo[c]; });
  if (!form.elements.pays.value) form.elements.pays.value = AL.lirePays();
  form.elements.pays.addEventListener("change", () => AL.ecrirePays(form.elements.pays.value));

  // Le solde affiché suit l'avance choisie.
  if (form.elements.avance) {
    form.elements.avance.addEventListener("change", () => {
      $("solde").textContent = AL.fcfa(AL.echeancier(v, form.elements.avance.value).solde);
    });
  }

  form.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const d = {};
    CHAMPS.forEach((c) => (d[c] = form.elements[c].value.trim()));
    const manquant = form.querySelector("[required]:invalid") ||
      ["nom", "tel", "pays", "ville", "quartier"].map((c) => form.elements[c]).find((el) => !el.value.trim());
    const erreur = $("commande-erreur");
    if (manquant) {
      erreur.textContent = "Merci de remplir les champs marqués d'une *.";
      erreur.hidden = false;
      manquant.focus();
      return;
    }
    if (d.tel.replace(/\D/g, "").length < 8) {
      erreur.textContent = "Le numéro de téléphone semble incomplet.";
      erreur.hidden = false;
      form.elements.tel.focus();
      return;
    }
    erreur.hidden = true;
    try { localStorage.setItem("al-client", JSON.stringify(d)); } catch (_) {}
    AL.ecrirePays(d.pays);
    d.avance = form.elements.avance ? form.elements.avance.value : null;
    const lien = AL.lienWhatsApp(AL.messageCommande(v, d));
    if (!window.open(lien, "_blank", "noopener")) location.href = lien;
  });

  /* ---------- Véhicules similaires ---------- */
  const autres = V.filter((x) => x.ref !== v.ref && x.modele === v.modele && x.photos.length)
    .sort((a, b) => Math.abs(a.annee - v.annee) - Math.abs(b.annee - v.annee) || Math.abs((a.prixFCFA || 0) - (v.prixFCFA || 0)) - Math.abs((b.prixFCFA || 0) - (v.prixFCFA || 0)))
    .slice(0, 4);
  const liste = autres.length ? autres : V.filter((x) => x.ref !== v.ref && x.marque === v.marque).slice(0, 4);
  $("similaires").innerHTML = liste.map((x) => AL.carte(x)).join("");
})();
