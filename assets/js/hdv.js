/* =====================================================================
   Vaelmyr Online : hôtel des ventes en ligne
   Lecture publique des annonces en cours ; achat, vente, retrait et
   encaissement passent par les fonctions SQL contrôlées (hdv_*).
   ===================================================================== */
(function () {
  "use strict";
  const V = window.V;
  const $ = V.$;

  const PAR_PAGE = 25;
  // Valeurs par défaut du serveur (affichées comme estimation ; le serveur fait foi)
  const TAUX_DEPOT = 0.02, TAXE = 0.05, TAXE_VIP = 0.03, NIVEAU_VIP_TAXE = 5;
  const ETATS = {
    active: ["En vente", "pastille-teal"], vendue: ["Vendue", ""],
    retiree: ["Retirée", "pastille-gris"], expiree: ["Expirée", "pastille-gris"]
  };
  const OPERATIONS = {
    achat: ["Achat", -1], vente: ["Vente", 1], mise_en_vente: ["Mise en vente (frais)", -1],
    retrait: ["Retrait", 0], expiration: ["Expiration", 0], encaissement: ["Encaissement", 1],
    or_achat: ["Achat d'or", -1], or_vente: ["Vente d'or", 1], or_ordre: ["Ordre d'or posé", -1], or_annule: ["Ordre d'or annulé", 0]
  };

  let db = null;
  try { db = V.db(); } catch (e) { db = null; }

  let utilisateur = null;
  let persos = [];
  let banque = null;
  let catalogue = new Map();
  let commerce = null; // réponse de mon_commerce()
  const filtres = { objet: "", q: "", tier: "", categorie: "", tri: "prix", page: 0 };
  let jetonAnnonces = 0;

  const entier = (v) => { const n = Math.floor(Number(v)); return Number.isFinite(n) ? n : null; };
  const nomObjet = (item, id) => (item && item.name) || id;
  const vipActif = (c) => c && c.vip_level >= NIVEAU_VIP_TAXE && c.premium_until && new Date(c.premium_until).getTime() > Date.now();
  /** Pourquoi ce compte ne peut pas acheter ni vendre depuis le site ("" si tout va bien). */
  function raisonBloque() {
    if (!utilisateur) return "Connecte-toi pour acheter et vendre.";
    if (!persos.length) return V.ERREURS.compte_non_verifie;
    if (!commerce) return "";
    if (commerce.raison) {
      return V.messageErreur(commerce.raison) + (commerce.raison === "jouer_dabord" && Number(commerce.minutes) > 0 ? " Encore " + V.nombre(commerce.minutes) + " min." : "");
    }
    return commerce.en_jeu ? V.ERREURS.personnage_en_jeu : "";
  }
  const peutCommercer = () => !raisonBloque();

  function remplirPersos(select, filtreVerifies) {
    const avant = select.value;
    V.vider(select);
    const liste = persos.filter((c) => !filtreVerifies || c.verified)
      .sort((a, b) => Number(b.verified) - Number(a.verified) || a.slot - b.slot);
    liste.forEach((c) => select.append(V.el("option", { value: c.id,
      texte: c.name + " · " + V.nombre(c.silver) + " pièces" })));
    if (!liste.length) select.append(V.el("option", { value: "", texte: "Aucun personnage" }));
    if (liste.some((c) => c.id === avant)) select.value = avant;
    return liste.length;
  }

  function ligneResume(libelle, valeur, classe) {
    return V.el("div", { class: classe || null }, V.el("span", { texte: libelle }), valeur);
  }

  // ================================================================== onglets
  const onglets = V.onglets($(".onglets"), (id) => {
    const nom = id.replace(/^o-/, "");
    history.replaceState(null, "", nom === "parcourir" ? location.pathname + location.search : "#" + nom);
    surOnglet(nom);
  });
  function surOnglet(nom) {
    if (nom === "vendre") afficherVendre();
    else if (nom === "mes") chargerMesAnnonces();
    else if (nom === "or") chargerOr();
    else if (nom === "historique") chargerHistorique();
  }

  // ================================================================== compte (facultatif)
  async function chargerCompte() {
    if (!db || !utilisateur) { persos = []; banque = null; commerce = null; majBandeau(); return; }
    const uid = utilisateur.id;
    const [c, b, p, m] = await Promise.all([
      db.from("characters").select("id,slot,name,level,silver,gold,verified,vip_level,premium_until").eq("account_id", uid).order("slot"),
      db.from("banks").select("ah_earnings,or_gains,verified,chests").eq("account_id", uid).maybeSingle(),
      db.from("profiles").select("pseudo").eq("id", uid).maybeSingle(),
      db.rpc("mon_commerce")
    ]);
    if (!utilisateur || utilisateur.id !== uid) return;
    persos = c.error ? [] : (c.data || []);
    banque = b.error ? null : b.data;
    commerce = m.error ? null : m.data;
    if (p.data) V.majBoutonCompte(p.data.pseudo);
    majBandeau();
  }

  function majBandeau() {
    const bandeau = $("#bandeau-hdv");
    if (utilisateur && !peutCommercer()) {
      $("#bandeau-texte").textContent = raisonBloque();
      bandeau.hidden = false;
    } else {
      bandeau.hidden = true;
    }
  }

  // ================================================================== parcourir
  async function chargerAnnonces() {
    const corps = $("#liste-annonces");
    const resultat = $("#resultat-annonces");
    if (!db) { resultat.textContent = "L'hôtel des ventes est indisponible pour le moment."; return; }
    const jeton = ++jetonAnnonces;
    resultat.textContent = "Chargement des annonces…";
    let q = db.from("auction_listings")
      .select("id,seller_name,item_id,qty_remaining,unit_price,expires_at,created_at,items!inner(name,category,tier,icon)", { count: "exact" })
      .eq("status", "active")
      .gt("expires_at", new Date().toISOString());
    if (filtres.categorie) q = q.eq("items.category", filtres.categorie);
    if (filtres.tier) q = q.eq("items.tier", Number(filtres.tier));
    if (filtres.objet) q = q.eq("item_id", filtres.objet);
    if (filtres.q) {
      // Le nom affiché peut être plus récent que celui du serveur : on cherche dans les noms affichés
      const plat = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
      let ids = null;
      try { ids = Array.from((await V.catalogue()).values()).filter((i) => plat(i.name).includes(plat(filtres.q))).map((i) => i.id); }
      catch (e) { ids = null; }
      if (jeton !== jetonAnnonces) return;
      if (!ids) q = q.ilike("items.name", "%" + filtres.q + "%");
      else q = q.in("item_id", ids.length ? ids : ["-"]);
    }
    const TRIS = { prix: ["unit_price", true], "prix-desc": ["unit_price", false], fin: ["expires_at", true], recent: ["created_at", false] };
    const tri = TRIS[filtres.tri] || TRIS.prix;
    const debut = filtres.page * PAR_PAGE;
    const r = await q.order(tri[0], { ascending: tri[1] }).order("id", { ascending: true }).range(debut, debut + PAR_PAGE - 1);
    if (jeton !== jetonAnnonces) return;
    if (r.error) {
      if (r.error.code === "PGRST103" && filtres.page > 0) { filtres.page = 0; return chargerAnnonces(); }
      V.vider(corps);
      resultat.textContent = V.messageErreur(r.error);
      return;
    }
    const total = r.count || 0;
    V.vider(corps);
    (r.data || []).forEach((a) => corps.append(ligneAnnonce(a)));
    resultat.textContent = total ? V.nombre(total) + (total > 1 ? " annonces en cours." : " annonce en cours.")
      : (filtres.q || filtres.tier || filtres.categorie || filtres.objet ? "Aucune annonce ne correspond à ta recherche."
        : "Aucune annonce pour le moment. Toutes les ventes viennent de vrais joueurs : sois le premier à vendre !");
    const pages = Math.max(1, Math.ceil(total / PAR_PAGE));
    $("#page-num").textContent = "Page " + (filtres.page + 1) + " sur " + pages;
    $("#page-prec").disabled = filtres.page <= 0;
    $("#page-suiv").disabled = filtres.page >= pages - 1;
  }

  function ligneAnnonce(a) {
    const item = Object.assign({ id: a.item_id }, a.items || {});
    return V.el("tr", null,
      V.el("td", null, V.el("div", { class: "annonce-objet" },
        V.vignette(item, a.item_id, 0),
        V.el("div", null,
          V.el("strong", { texte: nomObjet(item, a.item_id) }),
          V.el("small", { texte: "T" + item.tier + " · " + (V.CATEGORIES[item.category] || "") })))),
      V.el("td", { class: "num", "data-libelle": "Quantité", texte: V.nombre(a.qty_remaining) }),
      V.el("td", { class: "num", "data-libelle": "Prix unitaire" }, V.el("span", { class: "prix" }, V.argent(a.unit_price))),
      V.el("td", { "data-libelle": "Vendeur", texte: a.seller_name }),
      V.el("td", { "data-libelle": "Fin dans", texte: V.duree(new Date(a.expires_at).getTime() - Date.now()) }),
      V.el("td", null, V.el("button", { type: "button", class: "btn btn-or btn-petit", texte: "Acheter",
        "aria-label": "Acheter " + nomObjet(item, a.item_id), onclick: () => ouvrirAchat(a, item) })));
  }

  // Lien « Voir les annonces » de la fiche d'un objet
  const objetDemande = new URLSearchParams(location.search).get("objet") || "";
  if (/^[a-z0-9_]{1,64}$/.test(objetDemande)) {
    filtres.objet = objetDemande;
    V.catalogue().then((c) => {
      const zone = $("#filtre-objet");
      zone.append("Annonces pour : ", V.el("strong", { texte: nomObjet(c.get(objetDemande), objetDemande) }), " ",
        V.el("a", { href: "hotel-des-ventes.html", texte: "Tout voir" }));
      zone.hidden = false;
    }).catch(() => null);
  }

  function nouvelleRecherche() { filtres.page = 0; chargerAnnonces(); }
  let minuteurRecherche = null;
  $("#f-recherche").addEventListener("input", () => {
    clearTimeout(minuteurRecherche);
    minuteurRecherche = setTimeout(() => {
      const q = $("#f-recherche").value.replace(/[%_*\\]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40);
      if (q === filtres.q) return;
      filtres.q = q;
      nouvelleRecherche();
    }, 350);
  });
  $("#f-tier").addEventListener("change", () => { filtres.tier = $("#f-tier").value; nouvelleRecherche(); });
  $("#f-tri").addEventListener("change", () => { filtres.tri = $("#f-tri").value; nouvelleRecherche(); });
  $("#f-categories").addEventListener("click", (e) => {
    const b = e.target.closest("[data-categorie]");
    if (!b) return;
    V.$$("[data-categorie]", $("#f-categories")).forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    filtres.categorie = b.dataset.categorie;
    nouvelleRecherche();
  });
  $("#page-prec").addEventListener("click", () => { if (filtres.page > 0) { filtres.page--; chargerAnnonces(); } });
  $("#page-suiv").addEventListener("click", () => { filtres.page++; chargerAnnonces(); });

  // ------------------------------------------------------------------ achat
  const dlgAchat = $("#dlg-achat");
  let annonceAchat = null, itemAchat = null, requeteAchat = null;

  function ouvrirAchat(a, item) {
    if (!utilisateur) { location.href = "compte.html"; return; }
    annonceAchat = a; itemAchat = item; requeteAchat = V.uuid();
    V.vider($("#achat-objet")).append(
      V.vignette(item, a.item_id, 0),
      V.el("div", null,
        V.el("strong", { texte: nomObjet(item, a.item_id) }),
        V.el("small", { texte: "Vendu par " + a.seller_name + " · " + V.nombre(a.qty_remaining) + " disponible" + (a.qty_remaining > 1 ? "s" : "") })));
    const qte = $("#achat-qte");
    qte.max = String(a.qty_remaining);
    qte.value = "1";
    remplirPersos($("#achat-perso"), false);
    V.message($("#achat-msg"), "");
    if (!persos.length) V.message($("#achat-msg"), "Il te faut un personnage pour acheter.", "info");
    else if (!peutCommercer()) V.message($("#achat-msg"), raisonBloque(), "info");
    majResumeAchat();
    if (typeof dlgAchat.showModal === "function") dlgAchat.showModal();
  }

  function majResumeAchat() {
    if (!annonceAchat) return;
    const qte = entier($("#achat-qte").value);
    const perso = persos.find((c) => c.id === $("#achat-perso").value);
    const ok = qte !== null && qte >= 1 && qte <= annonceAchat.qty_remaining;
    const total = ok ? qte * annonceAchat.unit_price : 0;
    const resume = V.vider($("#achat-resume"));
    resume.append(
      ligneResume("Prix unitaire", V.argent(annonceAchat.unit_price)),
      ligneResume("Quantité", V.el("span", { texte: ok ? V.nombre(qte) : "?" })),
      ligneResume("Total", V.argent(total), "total"));
    if (perso) resume.append(ligneResume("Argent de " + perso.name + " après l'achat",
      perso.silver >= total ? V.argent(perso.silver - total) : V.el("span", { class: "erreur", texte: "insuffisant" })));
    $("#achat-valider").disabled = !ok || !perso || !peutCommercer() || perso.silver < total;
  }
  $("#achat-qte").addEventListener("input", majResumeAchat);
  $("#achat-perso").addEventListener("change", majResumeAchat);
  $("#achat-annuler").addEventListener("click", () => dlgAchat.close());

  $("#f-achat").addEventListener("submit", (e) => {
    e.preventDefault();
    if (!annonceAchat) return;
    const qte = entier($("#achat-qte").value);
    const perso = $("#achat-perso").value;
    V.occupe($("#achat-valider"), async () => {
      try {
        const r = await V.rpc("hdv_acheter", { p_character: perso, p_listing: annonceAchat.id, p_qty: qte, p_request: requeteAchat });
        requeteAchat = V.uuid();
        dlgAchat.close();
        V.toast("Achat réussi : " + V.nombre(r.quantite) + " × " + nomObjet(itemAchat, annonceAchat.item_id) + " pour " +
          V.nombre(r.total) + " pièces. Les objets sont dans ta banque.", "ok", 8000);
        await chargerCompte();
        chargerAnnonces();
      } catch (err) {
        if (err.code) requeteAchat = V.uuid(); // le serveur a répondu : un nouvel essai est une nouvelle requête
        V.message($("#achat-msg"), V.messageErreur(err), "erreur");
        if (["annonce_terminee", "annonce_introuvable", "quantite_insuffisante"].indexOf(err.code) >= 0) chargerAnnonces();
      }
    }).then(majResumeAchat);
  });

  // ================================================================== vendre
  let objetsBanque = [];
  let objetVente = null;
  let requeteVente = V.uuid();

  async function afficherVendre() {
    $("#vendre-connexion").hidden = !!utilisateur;
    $("#vendre-contenu").hidden = !utilisateur;
    if (!utilisateur) return;
    remplirPersos($("#v-perso"), false);
    const zone = $("#vendre-objets");
    V.vider(zone).append(V.el("p", { class: "meta" }, V.el("span", { class: "chargement" }), " Chargement de ta banque…"));
    const r = await db.from("bank_items").select("item_id,qty").eq("account_id", utilisateur.id).limit(1000);
    V.vider(zone);
    if (r.error) { zone.append(V.el("p", { class: "vide-texte", texte: V.messageErreur(r.error) })); return; }
    objetsBanque = V.trierObjets(r.data || [], catalogue).filter((l) => !l.item || l.item.tradeable !== false);
    if (!objetsBanque.length) {
      zone.append(V.el("p", { class: "vide-texte", texte: "Aucun objet à vendre dans ta banque." }));
    }
    objetsBanque.forEach((l) => {
      zone.append(V.el("button", {
        type: "button", class: "choix-objet", dataset: { id: l.item_id },
        "aria-pressed": String(!!objetVente && objetVente.item_id === l.item_id),
        "aria-label": nomObjet(l.item, l.item_id) + ", " + V.nombre(l.qty) + " en banque",
        onclick: () => choisirObjetVente(l)
      }, V.vignette(l.item, l.item_id, Number(l.qty))));
    });
    if (objetVente) {
      const encore = objetsBanque.find((l) => l.item_id === objetVente.item_id);
      if (encore) choisirObjetVente(encore); else viderVente();
    }
    majResumeVente();
  }

  function viderVente() {
    objetVente = null;
    V.vider($("#v-objet")).append(V.el("p", { class: "vide-texte", texte: "Aucun objet choisi." }));
    $("#v-prix-aide").textContent = "";
    majResumeVente();
  }

  async function choisirObjetVente(l) {
    objetVente = l;
    V.$$("#vendre-objets .choix-objet").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.id === l.item_id)));
    V.vider($("#v-objet")).append(
      V.vignette(l.item, l.item_id, 0),
      V.el("div", null,
        V.el("strong", { texte: nomObjet(l.item, l.item_id) }),
        V.el("small", { texte: "En banque : " + V.nombre(l.qty) })));
    const qte = $("#v-qte");
    qte.max = String(l.qty);
    if (!(entier(qte.value) >= 1) || entier(qte.value) > l.qty) qte.value = "1";
    const reference = l.item && l.item.base_price ? Number(l.item.base_price) : 0;
    if (!entier($("#v-prix").value) && reference) $("#v-prix").value = String(reference);
    const aide = $("#v-prix-aide");
    aide.textContent = reference ? "Prix de référence : " + V.nombre(reference) + " pièces." : "";
    majResumeVente();
    const r = await db.from("auction_listings").select("unit_price").eq("item_id", l.item_id).eq("status", "active")
      .gt("expires_at", new Date().toISOString()).order("unit_price", { ascending: true }).limit(1);
    if (objetVente !== l || r.error) return;
    if (r.data && r.data.length) aide.textContent += " Annonce la moins chère : " + V.nombre(r.data[0].unit_price) + " pièces.";
  }

  function majResumeVente() {
    const resume = V.vider($("#v-resume"));
    const qte = entier($("#v-qte").value);
    const prix = entier($("#v-prix").value);
    const heures = Number($("#v-duree").value);
    const perso = persos.find((c) => c.id === $("#v-perso").value);
    const ok = !!objetVente && qte !== null && qte >= 1 && qte <= objetVente.qty &&
      prix !== null && prix >= 1 && prix <= 1000000000000 && prix * qte <= 1e15;
    if (!ok) {
      resume.append(V.el("div", null, V.el("span", { texte: objetVente ? "Indique une quantité et un prix valides." : "Choisis un objet dans ta banque." })));
      $("#v-valider").disabled = true;
      return;
    }
    const valeur = prix * qte;
    const depot = Math.max(1, Math.round(valeur * TAUX_DEPOT * (1 + heures / 24)));
    const taux = vipActif(perso) ? TAXE_VIP : TAXE;
    const taxe = Math.round(valeur * taux);
    resume.append(
      ligneResume("Valeur de l'annonce", V.argent(valeur)),
      ligneResume("Frais de mise en vente (non remboursés)", V.argent(depot)),
      ligneResume("Taxe à la vente (" + Math.round(taux * 100) + " %)", V.argent(taxe)),
      ligneResume("Tu recevras si tout est vendu", V.argent(valeur - taxe), "total"));
    if (perso && perso.silver < depot) resume.append(V.el("div", null, V.el("span", { class: "erreur", texte: perso.name + " n'a pas assez d'argent pour les frais." })));
    $("#v-valider").disabled = !perso || perso.silver < depot || !peutCommercer();
  }
  ["#v-qte", "#v-prix"].forEach((s) => $(s).addEventListener("input", majResumeVente));
  ["#v-duree", "#v-perso"].forEach((s) => $(s).addEventListener("change", majResumeVente));

  $("#f-vendre").addEventListener("submit", (e) => {
    e.preventDefault();
    if (!objetVente) return;
    const params = {
      p_character: $("#v-perso").value, p_item: objetVente.item_id, p_qty: entier($("#v-qte").value),
      p_unit_price: entier($("#v-prix").value), p_hours: Number($("#v-duree").value), p_request: requeteVente
    };
    V.occupe($("#v-valider"), async () => {
      try {
        const r = await V.rpc("hdv_vendre", params);
        requeteVente = V.uuid();
        V.toast("Annonce créée. Frais payés : " + V.nombre(r.depot) + " pièces.", "ok", 7000);
        objetVente = null;
        $("#v-prix").value = "";
        $("#v-qte").value = "1";
        await chargerCompte();
        await afficherVendre();
        viderVente();
        chargerAnnonces();
      } catch (err) {
        if (err.code) requeteVente = V.uuid();
        V.toast(V.messageErreur(err), "erreur", 8000);
      }
    }).then(majResumeVente);
  });

  // ================================================================== mes annonces
  let requeteEncaisser = V.uuid();

  async function chargerMesAnnonces() {
    $("#mes-connexion").hidden = !!utilisateur;
    $("#mes-contenu").hidden = !utilisateur;
    if (!utilisateur) return;
    V.vider($("#mes-gains")).append(V.argent(banque ? banque.ah_earnings : 0), " ", V.or(banque ? banque.or_gains : 0));
    const nb = remplirPersos($("#mes-perso"), false);
    $("#mes-encaisser").disabled = !(banque && (Number(banque.ah_earnings) > 0 || Number(banque.or_gains) > 0)) || !nb;
    const corps = $("#mes-annonces");
    const r = await db.rpc("hdv_mes_annonces");
    V.vider(corps);
    if (r.error) {
      $("#mes-vide").hidden = false;
      $("#mes-vide").textContent = V.messageErreur(r.error);
      return;
    }
    const lignes = r.data || [];
    $("#mes-vide").hidden = lignes.length > 0;
    $("#mes-vide").textContent = "Tu n'as aucune annonce.";
    lignes.forEach((l) => {
      const item = catalogue.get(l.item_id);
      const etat = ETATS[l.status] || [l.status, "pastille-gris"];
      const active = l.status === "active";
      corps.append(V.el("tr", null,
        V.el("td", null, V.el("div", { class: "annonce-objet" },
          V.vignette(item, l.item_id, 0),
          V.el("div", null, V.el("strong", { texte: nomObjet(item, l.item_id) }),
            V.el("small", { texte: "Mise en vente le " + V.dateHeure(l.created_at) })))),
        V.el("td", { class: "num", "data-libelle": "Vendu", texte: V.nombre(l.qty_initial - l.qty_remaining) + " / " + V.nombre(l.qty_initial) }),
        V.el("td", { class: "num", "data-libelle": "Prix unitaire" }, V.el("span", { class: "prix" }, V.argent(l.unit_price))),
        V.el("td", { "data-libelle": "État" }, V.el("span", { class: ("pastille " + etat[1]).trim(), texte: etat[0] })),
        V.el("td", { "data-libelle": "Fin", texte: active ? "dans " + V.duree(new Date(l.expires_at).getTime() - Date.now()) : V.dateHeure(l.closed_at) }),
        V.el("td", null, active ? V.el("button", { type: "button", class: "btn btn-discret btn-petit", texte: "Retirer",
          onclick: (e) => retirer(e.currentTarget, l) }) : null)));
    });
  }

  function retirer(b, l) {
    if (!V.deuxiemeClic(b, "Confirmer le retrait")) return;
    V.occupe(b, async () => {
      try {
        const r = await V.rpc("hdv_retirer", { p_listing: l.id, p_request: V.uuid() });
        V.toast(V.nombre(r.rendu) + " objet" + (r.rendu > 1 ? "s rendus" : " rendu") + " à ta banque. Les frais de mise en vente ne sont pas remboursés.", "ok", 7000);
        await chargerMesAnnonces();
        chargerAnnonces();
      } catch (err) { V.toast(V.messageErreur(err), "erreur"); }
    });
  }

  $("#mes-encaisser").addEventListener("click", (e) => {
    const perso = $("#mes-perso").value;
    if (!perso) return;
    V.occupe(e.currentTarget, async () => {
      try {
        const r = await V.rpc("hdv_encaisser", { p_character: perso, p_request: requeteEncaisser });
        requeteEncaisser = V.uuid();
        V.toast(V.nombre(r.montant) + " pièces d'argent" + (Number(r.or) > 0 ? " et " + V.nombre(r.or) + " or" : "") + " encaissés.", "ok");
        await chargerCompte();
      } catch (err) {
        if (err.code) requeteEncaisser = V.uuid();
        V.toast(V.messageErreur(err), "erreur");
      }
    }).then(chargerMesAnnonces);
  });

  // ================================================================== échange de l'or
  let sensOr = "achat", prixOrTouche = false, requeteOr = V.uuid(), carnet = null;

  async function chargerOr() {
    if (!db) return;
    const [k, o] = await Promise.all([db.rpc("or_carnet"), utilisateur ? db.rpc("or_mes_ordres") : Promise.resolve({ data: [] })]);
    if (k.error) { V.message($("#or-msg"), V.messageErreur(k.error), "erreur"); return; }
    carnet = k.data;
    $("#or-dernier").textContent = carnet.dernier ? V.nombre(carnet.dernier) : "aucun échange";
    $("#or-moyenne").textContent = carnet.moyenne ? V.nombre(carnet.moyenne) : "aucune";
    $("#or-volume").textContent = V.nombre(carnet.volume) + " or";
    [["#or-ventes", carnet.ventes], ["#or-achats", carnet.achats]].forEach(([zone, lignes]) => {
      V.vider($(zone));
      if (!lignes.length) $(zone).append(V.el("p", { class: "vide-texte", texte: "Personne pour l'instant." }));
      lignes.forEach((l) => $(zone).append(V.el("div", null, V.argent(l.prix), V.or(l.qte))));
    });
    $("#or-connexion").hidden = !!utilisateur;
    $("#f-or").hidden = !utilisateur;
    const actifs = (o.data || []).filter((x) => x.statut === "actif");
    $("#or-ordres-bloc").hidden = !actifs.length;
    const corps = V.vider($("#or-ordres"));
    actifs.forEach((x) => corps.append(V.el("tr", null,
      V.el("td", { texte: x.sens === "achat" ? "Achat d'or" : "Vente d'or" }),
      V.el("td", { class: "num", "data-libelle": "Reste", texte: V.nombre(x.qte_restante) + " / " + V.nombre(x.qte_initiale) }),
      V.el("td", { class: "num", "data-libelle": "Prix pour 1 or" }, V.argent(x.prix)),
      V.el("td", { "data-libelle": "Fin dans", texte: V.duree(new Date(x.expires_at).getTime() - Date.now()) }),
      V.el("td", null, V.el("button", { type: "button", class: "btn btn-discret btn-petit", texte: "Annuler", onclick: (e) => annulerOr(e.currentTarget, x) })))));
    if (utilisateur) remplirPersos($("#or-perso"), false);
    proposerPrixOr();
    majResumeOr();
  }

  function proposerPrixOr() {
    if (prixOrTouche || !carnet) return;
    const face = sensOr === "achat" ? carnet.ventes : carnet.achats;
    const p = face.length ? face[0].prix : carnet.dernier;
    $("#or-prix").value = p ? String(p) : "";
  }

  function majResumeOr() {
    const resume = V.vider($("#or-resume"));
    const qte = entier($("#or-qte").value), prix = entier($("#or-prix").value);
    const perso = persos.find((c) => c.id === $("#or-perso").value);
    const ok = qte >= 1 && qte <= 1000000 && prix >= 1 && prix <= 1000000000;
    $("#or-valider").textContent = sensOr === "achat" ? "Acheter de l'or" : "Vendre de l'or";
    if (!ok || !perso) {
      resume.append(V.el("div", null, V.el("span", { texte: perso ? "Indique une quantité et un prix." : "Il te faut un personnage." })));
      $("#or-valider").disabled = true;
      return;
    }
    const total = qte * prix;
    const assez = sensOr === "achat" ? perso.silver >= total : perso.gold >= qte;
    resume.append(
      ligneResume(sensOr === "achat" ? "Tu payes au plus" : "Tu touches au moins", V.argent(total), "total"),
      ligneResume(perso.name + " a", sensOr === "achat" ? V.argent(perso.silver) : V.or(perso.gold)));
    if (!assez) resume.append(V.el("div", null, V.el("span", { class: "erreur", texte: V.ERREURS[sensOr === "achat" ? "argent_insuffisant" : "or_insuffisant"] })));
    $("#or-valider").disabled = !assez || !peutCommercer();
  }

  V.$$("[data-sens]").forEach((b) => b.addEventListener("click", () => {
    sensOr = b.dataset.sens; prixOrTouche = false;
    V.$$("[data-sens]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    proposerPrixOr(); majResumeOr();
  }));
  $("#or-qte").addEventListener("input", majResumeOr);
  $("#or-prix").addEventListener("input", () => { prixOrTouche = true; majResumeOr(); });
  $("#or-perso").addEventListener("change", majResumeOr);
  $("#f-or").addEventListener("submit", (e) => {
    e.preventDefault();
    const params = { p_character: $("#or-perso").value, p_sens: sensOr, p_qte: entier($("#or-qte").value), p_prix: entier($("#or-prix").value), p_request: requeteOr };
    V.occupe($("#or-valider"), async () => {
      try {
        const r = await V.rpc("or_placer_ordre", params);
        requeteOr = V.uuid();
        const fait = Number(r.echange), reste = Number(r.reste);
        V.message($("#or-msg"), (fait ? V.nombre(fait) + " or " + (params.p_sens === "achat" ? "acheté" : "vendu") + " pour " + V.nombre(r.argent) + " pièces d'argent. " : "") +
          (reste ? V.nombre(reste) + " or en attente à ce prix, pendant 30 jours." : ""), "ok");
        prixOrTouche = false;
        await chargerCompte();
      } catch (err) {
        if (err.code) requeteOr = V.uuid();
        V.message($("#or-msg"), V.messageErreur(err), "erreur");
      }
    }).then(chargerOr);
  });

  function annulerOr(b, x) {
    if (!V.deuxiemeClic(b, "Confirmer")) return;
    V.occupe(b, async () => {
      try {
        await V.rpc("or_annuler", { p_ordre: x.id, p_request: V.uuid() });
        V.toast("Ordre annulé. Ta mise t'attend dans les gains à encaisser (Mes annonces).", "ok", 8000);
        await chargerCompte();
      } catch (err) { V.toast(V.messageErreur(err), "erreur"); }
      chargerOr();
    });
  }

  // ================================================================== historique
  async function chargerHistorique() {
    $("#hist-connexion").hidden = !!utilisateur;
    if (!utilisateur) { $("#hist-table").hidden = true; $("#hist-vide").hidden = true; return; }
    const r = await db.from("auction_history").select("at,kind,item_id,qty,amount,character_name")
      .eq("account_id", utilisateur.id).order("at", { ascending: false }).limit(100);
    const corps = V.vider($("#hist-lignes"));
    if (r.error) { $("#hist-table").hidden = true; $("#hist-vide").hidden = false; $("#hist-vide").textContent = V.messageErreur(r.error); return; }
    const lignes = r.data || [];
    $("#hist-table").hidden = !lignes.length;
    $("#hist-vide").hidden = lignes.length > 0;
    $("#hist-vide").textContent = "Aucune opération pour l'instant.";
    lignes.forEach((h) => {
      const op = OPERATIONS[h.kind] || [h.kind, 0];
      const item = h.item_id ? catalogue.get(h.item_id) : null;
      const montant = Number(h.amount) > 0
        ? V.el("span", { class: "prix" }, op[1] < 0 ? "− " : op[1] > 0 ? "+ " : "", V.argent(h.amount)) : V.el("span", { texte: "—" });
      corps.append(V.el("tr", null,
        V.el("td", { texte: V.dateHeure(h.at) }),
        V.el("td", { "data-libelle": "Opération", texte: op[0] }),
        V.el("td", { "data-libelle": "Objet", texte: h.item_id ? nomObjet(item, h.item_id) + (h.qty ? " × " + V.nombre(h.qty) : "") : h.qty ? V.nombre(h.qty) + " or" : "—" }),
        V.el("td", { class: "num", "data-libelle": "Montant" }, montant),
        V.el("td", { "data-libelle": "Personnage", texte: h.character_name || "—" })));
    });
  }

  // ================================================================== démarrage
  if (db) {
    V.catalogue().then((c) => { catalogue = c; }).catch(() => null);
    db.auth.onAuthStateChange((evenement, session) => {
      setTimeout(async () => {
        const nouveau = session ? session.user : null;
        const change = (nouveau ? nouveau.id : null) !== (utilisateur ? utilisateur.id : null);
        utilisateur = nouveau;
        if (!change) return;
        if (!utilisateur) V.majBoutonCompte(null);
        await chargerCompte();
        const actif = onglets.actif();
        if (actif && actif !== "o-parcourir") surOnglet(actif.replace(/^o-/, ""));
      }, 0);
    });
  }
  chargerAnnonces();
  const voulu = location.hash.replace(/^#/, "");
  if (["vendre", "mes", "or", "historique"].indexOf(voulu) >= 0) onglets.activer("o-" + voulu);
})();
