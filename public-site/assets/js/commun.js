/* Fonctions partagées par toutes les pages : en-tête, pied de page,
   calcul des prix livrés, cartes véhicules, lien WhatsApp. */
(function () {
  const C = window.CONFIG;
  const E = C.entreprise;

  const nf = new Intl.NumberFormat("fr-FR");
  const fmt = (n) => nf.format(Math.round(n));
  const echapper = (value) => String(value ?? "").replace(/[&<>\"']/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

  /* ---------- Pays du client (mémorisé sur l'appareil) ---------- */
  function lirePays() {
    try { return localStorage.getItem("al-pays") || ""; } catch (e) { return ""; }
  }
  function ecrirePays(nom) {
    try { localStorage.setItem("al-pays", nom); } catch (e) {}
  }

  /* ---------- Prix (en FCFA) ---------- */
  function prixFCFA(v) {
    // Le prix vient de la grille commerciale data/prix.csv, posée sur chaque fiche par
    // outils/prix.py. Il n'est plus recalculé depuis le prix d'achat en dollars : la
    // grille fait foi. Un véhicule absent de la grille n'a pas de prix, et la fiche
    // affiche « prix sur demande » plutôt qu'un montant reconstitué.
    return v.prixFCFA || null;
  }
  const fcfa = (n) => fmt(n) + " FCFA";

  /* Paiement d'un véhicule, en FCFA : une avance, puis le solde à la livraison. Le solde est
     calculé par soustraction, avance + solde retombe donc toujours sur le prix total.
     Un seul endroit fait ce calcul. Sans montant choisi, l'avance vaut le minimum. */
  function estCamion(v) {
    return v.categorie === "Camions" || C.avance.motifCamion.test((v.modele || "") + " " + (v.nom || ""));
  }
  function echeancier(v, choisie) {
    const total = prixFCFA(v);
    if (!total) return null;
    const camion = estCamion(v);
    const min = camion ? C.avance.camion : C.avance.min;
    const max = camion ? C.avance.camion : C.avance.max;
    const avance = Math.min(max, Math.max(min, Number(choisie) || min));
    return { total, camion, min, max, avance, solde: total - avance };
  }

  /* ---------- Ordre commercial du catalogue ----------
     Accessibilité, puis demande, puis utilité, puis premium, puis luxe. Une Yaris passe
     devant une Land Cruiser : le client cherche d'abord une voiture qu'il peut acheter. */
  function priorite(v) {
    const P = C.priorites;
    if (!P) return 0;
    const N = P.notes;
    if (P.luxe.indexOf(v.modele) >= 0) return N.luxe;
    if (P.accessibles.indexOf(v.modele) >= 0) return N.accessibles;
    if (P.populaires.indexOf(v.modele) >= 0) return N.populaires;
    if (P.marquesPremium.indexOf(v.marque) >= 0) return N.premium;
    return N.courants;
  }

  /* Ordonne une liste selon les rangs ci-dessus. À l'intérieur d'un rang les modèles sont
     pris à tour de rôle : les premières pages montrent une Yaris, une Corolla, une Camry,
     une RAV4… plutôt que trente Yaris d'affilée. */
  function ordonner(liste) {
    const P = C.priorites || {};
    const rangs = new Map();
    liste.forEach((v) => {
      const r = priorite(v);
      if (!rangs.has(r)) rangs.set(r, new Map());
      const modeles = rangs.get(r);
      if (!modeles.has(v.modele)) modeles.set(v.modele, []);
      modeles.get(v.modele).push(v);
    });

    const recents = (a, b) => (b.annee - a.annee) || (!!b.prixFCFA - !!a.prixFCFA) || (b.photos.length - a.photos.length);
    const sortie = [];
    [...rangs.keys()].sort((a, b) => b - a).forEach((r) => {
      const groupes = [...rangs.get(r).entries()];
      // Dans le rang le plus haut, l'ordre des modèles est celui de la liste de priorités ;
      // ailleurs, les modèles les mieux fournis passent devant.
      groupes.sort((a, b) => {
        const ia = (P.accessibles || []).indexOf(a[0]), ib = (P.accessibles || []).indexOf(b[0]);
        if (ia >= 0 || ib >= 0) return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
        return b[1].length - a[1].length;
      });
      groupes.forEach(([, g]) => g.sort(recents));
      for (let i = 0; groupes.some(([, g]) => g.length > i); i += 1) {
        groupes.forEach(([, g]) => { if (g[i]) sortie.push(g[i]); });
      }
    });
    return sortie;
  }

  /* ---------- Libellés ---------- */
  function titre(v) {
    const nom = v.nom === "Autre" ? "" : " " + v.nom;
    return v.marque + nom;
  }
  function photo(v, i) {
    if (!v.photos || !v.photos.length) return "";
    const p = v.photos[i || 0];
    if (/^(?:https?:)?\/\//i.test(p) || p.charAt(0) === "/") return p;
    // Apres fusion de deux annonces, une photo peut venir de l'autre dossier :
    // elle est alors stockee avec son chemin complet.
    return C.dossierImages + encodeURI(p.includes("/") ? p : v.dossier + "/" + p);
  }
  /* ---------- Adresse d'une fiche ----------
     Une vraie adresse par vehicule au lieu d'un parametre de requete : c'est ce qui
     permet a Google d'indexer chaque fiche, et a WhatsApp d'afficher un apercu avec
     la photo et le prix. Le dossier de photos sert de repere, il est deja unique. */
  function lienVehicule(v) {
    return "/v/" + (v.urlSlug || v.dossier.replace("_", "-"));
  }
  function lienWhatsApp(message) {
    return E.whatsapp ? "https://wa.me/" + E.whatsapp + "?text=" + encodeURIComponent(message) : "/devis";
  }
  function messageVehicule(v, pays) {
    const e = echeancier(v);
    return (
      "Bonjour " + E.nom + ", je suis intéressé(e) par ce véhicule :\n" +
      "• " + titre(v) + " " + (v.annee || "") + " — Réf. " + v.ref + "\n" +
      (e
        ? "• Prix clé en main : " + fcfa(e.total) + "\n" +
          "• Avance : " + (e.camion ? fcfa(e.avance) : "de " + fmt(e.min) + " à " + fcfa(e.max)) + "\n" +
          "• Le reste à la livraison\n"
        : "") +
      (pays ? "• Livraison : " + pays + "\n" : "") +
      "Pouvez-vous me confirmer la disponibilité et le délai de livraison ?"
    );
  }

  /* Bon de commande envoyé depuis la fiche : le véhicule puis les coordonnées du client,
     de quoi enregistrer la commande sans lui reposer de questions. */
  function messageCommande(v, c) {
    const prix = prixFCFA(v);
    const e = echeancier(v, c.avance);
    const carac = [v.km != null ? fmt(v.km) + " km" : null, v.boite, v.carburant, v.couleur, v.origine ? "situé à " + v.origine : null]
      .filter(Boolean).join(" · ");
    return (
      "Bonjour " + E.nom + ", je souhaite commander ce véhicule.\n\n" +
      "*1. Véhicule*\n" +
      "• " + titre(v) + " " + (v.annee || "") + " — " + (v.etat || "") + "\n" +
      "• Réf. " + v.ref + "\n" +
      (carac ? "• " + carac + "\n" : "") +
      (prix ? "• Prix clé en main : " + fcfa(prix) + "\n" : "") +
      (e ? "• Avance que je verse : " + fcfa(e.avance) + "\n• Solde à la livraison : " + fcfa(e.solde) + "\n" : "") +
      "• Fiche : " + location.origin + lienVehicule(v) + "\n\n" +
      blocClient(c)
    );
  }
  function blocClient(c) {
    return (
      "*2. Mes informations*\n" +
      "Nom & Prénom : " + c.nom + "\n" +
      "Pays / Ville / Quartier : " + [c.pays, c.ville, c.quartier].join(" / ") + "\n" +
      "Téléphone : " + c.tel + "\n" +
      (c.email ? "E-mail : " + c.email + "\n" : "") +
      (c.remarque ? "Remarque : " + c.remarque + "\n" : "") +
      "\nMerci de me confirmer la disponibilité pour démarrer la procédure."
    );
  }

  /* ---------- Pièces détachées ----------
     Catalogue à part (data/pieces.js) : un moteur n'a ni boîte ni places, mais un code
     moteur, une cylindrée et le véhicule dont il provient. */
  /* Titre d'une pièce : sa nature puis le véhicule qui va avec — « Moteur Toyota Corolla
     Axio », « Cache sous moteur Toyota Sienta ». Le code moteur est donné à part. */
  function titrePiece(p) {
    return p.type + " " + originePiece(p);
  }
  const estMoteur = (p) => p.type === "Moteur";
  // Pour un moteur, c'est son code ; pour une autre pièce, le moteur sur lequel elle se monte.
  function codePiece(p) {
    return (estMoteur(p) ? "Code " : "Pour moteur ") + p.code;
  }
  function originePiece(p) {
    return [p.marque, p.modele].filter(Boolean).join(" ");
  }
  function photoPiece(p, i) {
    if (!p.photos || !p.photos.length) return "";
    if (/^(?:https?:)?\/\//i.test(p.photos[i || 0]) || p.photos[i || 0].charAt(0) === "/") return p.photos[i || 0];
    return C.dossierImages + encodeURI(p.dossier + "/" + p.photos[i || 0]);
  }
  function lienPiece(p) {
    return "/p/" + p.adresse;
  }
  function cartePiece(p) {
    const img = photoPiece(p);
    const infos = [codePiece(p), p.annee, estMoteur(p) && p.cylindree ? fmt(p.cylindree) + " cm³" : null].filter(Boolean);
    const prix = p.prixFCFA ? "<strong>" + fmt(p.prixFCFA) + " <small>FCFA</small></strong>" : '<strong class="sur-demande">Prix sur demande</strong>';
    return (
      '<article class="carte carte-piece">' +
      '<a class="carte-lien" href="' + echapper(lienPiece(p)) + '" aria-label="' + echapper(titrePiece(p) + " " + p.code) + '">' +
      '<div class="carte-img">' +
      (img ? '<img src="' + echapper(img) + '" alt="" loading="lazy" onerror="this.remove()">' : "") +
      '<div class="carte-img-vide">' + ICONES.moteur + "</div>" +
      '<span class="badge badge-piece' + (estMoteur(p) ? "" : " badge-autre") + '">' + (estMoteur(p) ? "Moteur" : "Pièce") + "</span>" +
      (p.photos && p.photos.length ? '<span class="nb-photos">' + p.photos.length + " photos</span>" : "") +
      "</div>" +
      '<div class="carte-corps">' +
      '<h3 class="carte-titre">' + echapper(titrePiece(p)) + "</h3>" +
      '<p class="carte-infos">' + infos.map((x) => "<span>" + echapper(x) + "</span>").join("") + "</p>" +
      '<div class="carte-prix">' +
      prix +
      '<span class="prix-inclus">Prix tout compris</span>' +
      "</div></div></a></article>"
    );
  }
  function messageCommandePiece(p, c) {
    const carac = [codePiece(p), p.annee ? "véhicule de " + p.annee : null, estMoteur(p) && p.cylindree ? fmt(p.cylindree) + " cm³" : null,
      p.carburant, p.km != null ? fmt(p.km) + " km" : null, p.chassis ? "châssis " + p.chassis : null]
      .filter(Boolean).join(" · ");
    return (
      "Bonjour " + E.nom + ", je souhaite commander cette pièce.\n\n" +
      "*1. Pièce*\n" +
      "• " + titrePiece(p) + " — " + (p.etat || "Occasion") + ", origine " + (p.origine || "Japon") + "\n" +
      "• Réf. " + p.ref + "\n" +
      (carac ? "• " + carac + "\n" : "") +
      "• Prix tout compris : " + fcfa(p.prixFCFA) + "\n" +
      "• Fiche : " + location.origin + lienPiece(p) + "\n\n" +
      blocClient(c)
    );
  }

  /* ---------- Icônes ---------- */
  const ICONES = {
    whatsapp:
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.64.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.8.37-.27.3-1.04 1.02-1.04 2.49s1.07 2.89 1.22 3.09c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35M12.05 21.5h-.01a9.4 9.4 0 0 1-4.8-1.31l-.34-.2-3.57.93.95-3.48-.22-.36a9.4 9.4 0 0 1-1.44-5.02c0-5.2 4.23-9.44 9.44-9.44 2.52 0 4.89.99 6.67 2.77a9.37 9.37 0 0 1 2.76 6.68c0 5.2-4.24 9.43-9.44 9.43m8.03-17.46A11.27 11.27 0 0 0 12.05.72C5.8.72.7 5.8.7 12.06c0 2 .52 3.95 1.52 5.67L.6 23.28l5.69-1.49a11.3 11.3 0 0 0 5.76 1.47h.01c6.25 0 11.34-5.09 11.34-11.34 0-3.03-1.18-5.88-3.32-8.02"/></svg>',
    facebook:
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M24 12.07C24 5.4 18.63 0 12 0S0 5.4 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.49h3.05V9.41c0-3.02 1.8-4.7 4.54-4.7 1.31 0 2.68.24 2.68.24v2.97h-1.5c-1.5 0-1.96.93-1.96 1.89v2.26h3.33l-.53 3.49h-2.8V24C19.62 23.1 24 18.1 24 12.07"/></svg>',
    menu: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M3 12h18M3 18h18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    fermer: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    document: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M9 13h6M9 17h4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
    loupe: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="M20 20l-3.6-3.6M11 8v6M8 11h6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    fleche: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    voiture:
      '<svg viewBox="0 0 64 32" aria-hidden="true"><path fill="currentColor" d="M8 22c-2.2 0-4-1.1-4-3.2v-3.4c0-1.4 1-2.6 2.4-2.9l7.2-1.4 6.6-5.3c1.1-.9 2.5-1.4 3.9-1.4h13.5c1.7 0 3.3.7 4.4 2l4.3 4.8 7.4 1.4c2.3.4 4 2.4 4 4.8v1.8c0 2-1.6 3.6-3.6 3.6h-2.2a6.5 6.5 0 0 0-12.8 0H20.9a6.5 6.5 0 0 0-12.8 0zm6.5 6.2a4.2 4.2 0 1 1 0-8.4 4.2 4.2 0 0 1 0 8.4m33.8 0a4.2 4.2 0 1 1 0-8.4 4.2 4.2 0 0 1 0 8.4M22.3 11.2h9.8V6.6h-6.4c-.8 0-1.5.3-2.1.8l-4.1 3.8zm12.3 0h11.8l-3.3-3.6c-.6-.6-1.4-1-2.3-1h-6.2z"/></svg>',
  };

  // Moteur stylisé : bloc, culasse et tubulures. Sert de repli quand une photo manque.
  ICONES.moteur =
    '<svg viewBox="0 0 64 40" aria-hidden="true"><path fill="currentColor" d="M18 6h18v4h-4v3h10l4 4h6v-3h4v16h-4v-3h-4l-6 6H22l-4-4h-6v6H6V13h6v5h4v-5h6v-3h-4z"/></svg>';

  /* ---------- Carte véhicule ---------- */
  function carte(v) {
    const prix = prixFCFA(v);
    const img = photo(v);
    const km = v.km ? fmt(v.km) + " km" : "0 km";
    const nom = echapper(titre(v));
    return (
      '<article class="carte">' +
      '<a class="carte-lien" href="' + echapper(lienVehicule(v)) + '" aria-label="' + nom + " " + echapper(v.annee || "") + '">' +
      '<div class="carte-img">' +
      (img ? '<img src="' + echapper(img) + '" alt="" loading="lazy" onerror="this.remove()">' : "") +
      '<div class="carte-img-vide">' + ICONES.voiture + "</div>" +
      '<span class="badge ' + (v.etat === "Neuf" ? "badge-neuf" : "") + '">' + echapper(v.etat) + "</span>" +
      (v.photos && v.photos.length ? '<span class="nb-photos">' + v.photos.length + " photos</span>" : "") +
      "</div>" +
      '<div class="carte-corps">' +
      '<h3 class="carte-titre">' + nom + "</h3>" +
      '<p class="carte-infos"><span>' + echapper(v.annee || "—") + "</span><span>" + km + "</span><span>" + echapper(v.boite) + "</span></p>" +
      '<div class="carte-prix">' +
      (prix
        ? "<strong>" + fmt(prix) + " <small>FCFA</small></strong>" +
          '<span class="prix-inclus">Prix clé en main</span>'
        : '<strong class="sur-demande">Prix sur demande</strong>') +
      "</div></div></a></article>"
    );
  }

  /* ---------- En-tête et pied de page ---------- */
  function entete(actif) {
    const liens = [
      ["/", "Accueil", "accueil"],
      ["/catalogue.html", "Nos véhicules", "catalogue"],
      ["/camions", "Camions", "camions"],
      ["/pieces.html", "Pièces détachées", "pieces"],
      ["/services", "Nos services", "services"],
    ];
    const nav = liens
      .map((l) => '<a href="' + l[0] + '"' + (l[2] === actif ? ' aria-current="page"' : "") + ">" + l[1] + "</a>")
      .join("") +
      '<details class="nav-more"><summary>Entreprise</summary><div class="nav-more-menu">' +
      '<a href="/a-propos">À propos de nous</a><a href="/certifications">Nos certifications</a><a href="/faq">FAQ</a><a href="/contact">Contact</a>' +
      '</div></details>';
    return (
      '<div class="bandeau"><div class="conteneur bandeau-in">' +
      "<span>Ferdinand Logistique \u00b7 v\u00e9hicules, pi\u00e8ces et accompagnement logistique selon votre destination</span>" +
      "</div></div>" +
      '<header class="entete"><div class="conteneur entete-in">' +
      '<a class="logo" href="/"><img class="logo-marque" src="' + echapper(E.logo || '/assets/img/ferdinand-mark.svg') + '" alt="" width="48" height="48">' +
      '<span class="logo-texte"><strong>' + echapper(E.logoTitre || E.nom) + "</strong>" +
      (E.logoSous ? "<small>" + echapper(E.logoSous) + "</small>" : "") + "</span></a>" +
      '<nav class="nav" id="nav" aria-label="Navigation principale">' + nav + '</nav><a class="btn btn-or entete-cta" href="/devis">Demander un devis</a>' +
      '<button class="burger" id="burger" aria-label="Menu" aria-expanded="false">' + ICONES.menu + "</button>" +
      "</div></header>"
    );
  }

  function pied() {
    const an = new Date().getFullYear();
    return (
      '<footer class="pied"><div class="conteneur pied-grille">' +
      '<div><a class="logo logo-clair" href="/"><img class="logo-marque" src="' + echapper(E.logo || '/assets/img/ferdinand-mark.svg') + '" alt="" width="48" height="48">' +
      '<span class="logo-texte"><strong>' + echapper(E.logoTitre || E.nom) + "</strong>" +
      (E.logoSous ? "<small>" + echapper(E.logoSous) + "</small>" : "") + "</span></a>" +
      "<p class=\"devise\">Votre partenaire automobile et logistique en Afrique francophone.</p><p>Véhicules, pièces détachées et solutions de transport, avec un accompagnement logistique \u00e9tudi\u00e9 selon votre commande et votre destination.</p></div>" +
      "<div><h4>Navigation</h4><a href=\"catalogue.html\">Tous les véhicules</a><a href=\"pieces.html\">Pièces &amp; moteurs</a><a href=\"catalogue.html?marque=Toyota\">Toyota</a><a href=\"catalogue.html?marque=Mercedes-Benz\">Mercedes-Benz</a><a href=\"catalogue.html?marque=Jetour\">Jetour</a></div>" +
      "<div><h4>Services</h4><a href=\"/#services\">Approvisionnement automobile</a><a href=\"/#services\">Vente de véhicules en gros</a><a href=\"/pieces.html\">Pièces et moteurs</a><a href=\"/#services\">Transport maritime</a><a href=\"/devis\">Demander un devis logistique</a></div>" +
      "<div><h4>Contact</h4>" +
      (E.whatsapp ? '<a href="' + echapper(lienWhatsApp("Bonjour " + E.nom + ".")) + '" target="_blank" rel="noopener">WhatsApp : ' + echapper(E.whatsappAffiche) + "</a>" : "") +
      (E.phone ? '<a href="tel:' + echapper(E.phone.replace(/[^+\d]/g, '')) + '">Téléphone : ' + echapper(E.phone) + "</a>" : "") +
      (E.email ? '<a href="mailto:' + echapper(E.email) + '">' + echapper(E.email) + "</a>" : "") +
      (E.adresse ? "<span>" + echapper(E.adresse) + "</span>" : "") +
      (E.facebook ? '<a href="' + echapper(E.facebook) + '" target="_blank" rel="noopener">Facebook</a>' : "") +
      (E.instagram ? '<a href="' + echapper(E.instagram) + '" target="_blank" rel="noopener">Instagram</a>' : "") +
      (E.tiktok ? '<a href="' + echapper(E.tiktok) + '" target="_blank" rel="noopener">TikTok</a>' : "") + "</div>" +
      "</div>" +
      (C.paysPages && C.paysPages.length
        ? '<div class="conteneur pied-pays"><h4>Nous livrons dans ces pays</h4><p>' +
          C.paysPages.map((p) => '<a href="' + p.lien + '">' + p.nom + "</a>").join("") +
          "</p></div>"
        : "") +
      '<div class="conteneur pied-newsletter"><div><span class="surtitre">Restez informé</span><h3>Les nouveautés du stock, directement par e-mail.</h3><p>Recevez les nouveaux véhicules, pièces et services disponibles.</p></div><form id="newsletter-form"><label class="newsletter-champ"><span>Votre adresse e-mail</span><input type="email" name="email" autocomplete="email" placeholder="votre@email.com" required></label><label class="newsletter-consentement"><input type="checkbox" name="consent" required><span>J’accepte de recevoir les actualités de Ferdinand Logistique.</span></label><button class="btn btn-or" type="submit">M’inscrire</button><p id="newsletter-message" role="status" aria-live="polite"></p></form></div>' +
      '<div class="conteneur pied-bas"><span>© ' + an + " " + E.nomComplet + ". Tous droits réservés.</span>" +
      "<span>Prix clé en main en FCFA, transport et dédouanement compris. Disponibilité à confirmer.</span></div></footer>"
    );
  }

  /* Bouton WhatsApp rond, toujours visible en bas de l'écran. Les fiches véhicule s'en
     passent : leur bouton « Commander sur WhatsApp » ferait doublon. */
  function monter(actif, options) {
    document.getElementById("entete").innerHTML = entete(actif);
    document.getElementById("pied").innerHTML = pied();

    const newsletter = document.getElementById("newsletter-form");
    if (newsletter) newsletter.addEventListener("submit", async (event) => {
      event.preventDefault();
      const message = document.getElementById("newsletter-message");
      const button = newsletter.querySelector("button[type=submit]");
      button.disabled = true;
      message.textContent = "Envoi en cours…";
      try {
        const response = await fetch("/api/public/newsletter", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: newsletter.elements.email.value.trim(), consent: newsletter.elements.consent.checked }) });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Inscription impossible pour le moment.");
        message.textContent = result.message || "Merci, votre inscription est enregistrée.";
        newsletter.reset();
      } catch (error) { message.textContent = error.message; }
      finally { button.disabled = false; }
    });

    if (!(options && options.sansWaFlottant)) {
      const wa = document.createElement("a");
      wa.className = "wa-flottant";
      wa.href = lienWhatsApp("Bonjour " + E.nom + ", je souhaite des informations.");
      wa.target = "_blank";
      wa.rel = "noopener";
      wa.setAttribute("aria-label", "Nous écrire sur WhatsApp");
      wa.innerHTML = ICONES.whatsapp;
      document.body.appendChild(wa);
    }
    if (E.phone) {
      const call = document.createElement("a");
      call.className = "appel-flottant";
      call.href = "tel:" + E.phone.replace(/[^+\d]/g, "");
      call.textContent = "Appeler";
      call.setAttribute("aria-label", "Appeler Ferdinand Logistique");
      document.body.appendChild(call);
    }

    const burger = document.getElementById("burger");
    const nav = document.getElementById("nav");
    burger.addEventListener("click", () => {
      const ouvert = nav.classList.toggle("ouvert");
      burger.setAttribute("aria-expanded", ouvert);
      burger.innerHTML = ouvert ? ICONES.fermer : ICONES.menu;
    });
    nav.addEventListener("click", (e) => {
      if (e.target.tagName === "A") { nav.classList.remove("ouvert"); nav.querySelector(".nav-more")?.removeAttribute("open"); burger.innerHTML = ICONES.menu; }
    });
  }


  /* ---------- Visionneuse plein écran ----------
     Ouvre une photo en grand : flèches, balayage, pincement et double-tape pour zoomer.
     Le bouton « retour » du téléphone referme la visionneuse au lieu de quitter la page. */
  let vis = null;

  function construireVisionneuse() {
    const el = document.createElement("div");
    el.className = "visionneuse";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-modal", "true");
    el.setAttribute("aria-label", "Photo en plein écran");
    el.innerHTML =
      '<button class="vis-fermer" aria-label="Fermer">' + ICONES.fermer + "</button>" +
      '<button class="vis-nav prec" aria-label="Photo précédente">' + ICONES.fleche + "</button>" +
      '<button class="vis-nav suiv" aria-label="Photo suivante">' + ICONES.fleche + "</button>" +
      '<div class="vis-scene"><img alt="" draggable="false"></div>' +
      '<div class="vis-barre"><span class="vis-compteur"></span>' +
      '<span class="vis-aide">Touchez deux fois ou pincez pour agrandir</span></div>';
    document.body.appendChild(el);
    return el;
  }

  function visionneuse(photos, depart, auChangement) {
    if (!photos || !photos.length) return;
    if (!vis) vis = construireVisionneuse();

    const scene = vis.querySelector(".vis-scene");
    const img = vis.querySelector("img");
    const compteur = vis.querySelector(".vis-compteur");
    let i = depart || 0;
    let echelle = 1, tx = 0, ty = 0;              // zoom et déplacement courants
    const pointeurs = new Map();
    let dernierAppui = 0, ecart0 = 0, echelle0 = 1, glisse = null;

    const appliquer = (anime) => {
      img.style.transition = anime ? "transform .18s ease-out" : "none";
      img.style.transform = "translate(" + tx + "px," + ty + "px) scale(" + echelle + ")";
      vis.classList.toggle("zoome", echelle > 1);
    };
    const reinitialiser = (anime) => { echelle = 1; tx = ty = 0; appliquer(anime); };

    function aller(k) {
      i = (k + photos.length) % photos.length;
      img.src = photos[i];
      compteur.textContent = i + 1 + " / " + photos.length;
      reinitialiser(false);
      if (auChangement) auChangement(i);
      // Les photos voisines sont préchargées pour un défilement immédiat.
      [i + 1, i - 1].forEach((j) => {
        const p = photos[(j + photos.length) % photos.length];
        if (p) new Image().src = p;
      });
    }

    /** Zoome autour d'un point de l'écran, qui reste sous le doigt. */
    function zoomer(facteur, px, py) {
      const cible = Math.min(4, Math.max(1, echelle * facteur));
      const r = scene.getBoundingClientRect();
      const x = px - r.left - r.width / 2;
      const y = py - r.top - r.height / 2;
      const f = cible / echelle;
      tx = x - f * (x - tx);
      ty = y - f * (y - ty);
      echelle = cible;
      if (echelle === 1) { tx = ty = 0; }
      appliquer(true);
    }

    function fermer() {
      vis.classList.remove("ouverte");
      document.body.classList.remove("vis-ouverte");
      document.removeEventListener("keydown", clavier);
      window.removeEventListener("popstate", surRetour);
      if (history.state && history.state.visionneuse) history.back();
    }
    function surRetour() { fermer(); }
    function clavier(e) {
      if (e.key === "Escape") fermer();
      else if (e.key === "ArrowLeft") aller(i - 1);
      else if (e.key === "ArrowRight") aller(i + 1);
      else return;
      e.preventDefault();
    }

    vis.onclick = (e) => {
      if (e.target.closest(".vis-fermer")) return fermer();
      if (e.target.closest(".prec")) return aller(i - 1);
      if (e.target.closest(".suiv")) return aller(i + 1);
      if (e.target === scene) fermer();          // toucher le fond referme
    };

    scene.onpointerdown = (e) => {
      scene.setPointerCapture(e.pointerId);
      pointeurs.set(e.pointerId, e);
      if (pointeurs.size === 2) {
        const [a, b] = [...pointeurs.values()];
        ecart0 = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
        echelle0 = echelle;
      } else {
        glisse = { x: e.clientX, y: e.clientY, tx, ty, bouge: false };
      }
    };
    scene.onpointermove = (e) => {
      if (!pointeurs.has(e.pointerId)) return;
      pointeurs.set(e.pointerId, e);
      if (pointeurs.size === 2) {
        const [a, b] = [...pointeurs.values()];
        const ecart = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
        if (ecart0 > 0) {
          const cible = Math.min(4, Math.max(1, (echelle0 * ecart) / ecart0));
          zoomer(cible / echelle, (a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2);
        }
        return;
      }
      if (!glisse) return;
      const dx = e.clientX - glisse.x;
      const dy = e.clientY - glisse.y;
      if (Math.abs(dx) > 6 || Math.abs(dy) > 6) glisse.bouge = true;
      if (echelle > 1) { tx = glisse.tx + dx; ty = glisse.ty + dy; appliquer(false); }
    };
    scene.onpointerup = (e) => {
      pointeurs.delete(e.pointerId);
      if (!glisse) return;
      const dx = e.clientX - glisse.x;
      const dy = e.clientY - glisse.y;

      if (echelle === 1 && glisse.bouge) {
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) aller(i + (dx < 0 ? 1 : -1));
        else if (dy > 110) fermer();             // balayage vers le bas : on referme
      } else if (!glisse.bouge) {
        const maintenant = Date.now();
        if (maintenant - dernierAppui < 300) {
          zoomer(echelle > 1 ? 1 / echelle : 2.5, e.clientX, e.clientY);
          dernierAppui = 0;
        } else {
          dernierAppui = maintenant;
        }
      }
      glisse = null;
    };
    scene.onpointercancel = (e) => { pointeurs.delete(e.pointerId); glisse = null; };

    aller(i);
    vis.classList.add("ouverte");
    document.body.classList.add("vis-ouverte");
    document.addEventListener("keydown", clavier);
    history.pushState({ visionneuse: true }, "");
    window.addEventListener("popstate", surRetour);
  }

  window.AL = {
    fmt, fcfa, lirePays, ecrirePays, prixFCFA, echeancier, priorite, ordonner, titre, photo,
    lienVehicule, lienWhatsApp, messageVehicule, messageCommande, carte, monter, visionneuse, ICONES,
    titrePiece, originePiece, codePiece, estMoteur, photoPiece, lienPiece, cartePiece, messageCommandePiece, echapper,
  };
})();
