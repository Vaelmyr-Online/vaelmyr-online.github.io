/* =====================================================================
   Vaelmyr Online : panneau d'administration
   Rien n'est secret ici. Chaque lecture (admin_voir) et chaque action (admin_agir) est contrôlée par la base :
   rôle admin + mot de passe + code du téléphone. Tout texte de joueur est inséré avec textContent.
   ===================================================================== */
(function () {
  "use strict";
  const V = window.V, $ = V.$, el = V.el, N = V.nombre;
  const L = window.VAELMYR_LISTES || { skins: {}, titres: {}, collection: {} };
  Object.assign(V.ERREURS, {
    acces_refuse: "Ce compte n'est pas administrateur.", code_requis: "Le code du téléphone est demandé à nouveau.",
    compte_suspendu: "Ce compte est suspendu.", jamais_joue: "Ce joueur n'a pas encore lancé le jeu avec ce compte.",
    objet_inconnu: "Objet inconnu.", compte_admin: "Impossible sur un compte administrateur.", motif_requis: "Écris la raison.",
    confirmation_incorrecte: "Le mot de confirmation n'est pas le bon.", texte_invalide: "Texte vide ou trop long (400 caractères au plus).",
    sans_faction: "Ce personnage n'a pas de faction.", rien_a_faire: "C'était déjà fait.", trop_tard: "Trop tard : le don est déjà parti.",
    evenement_deja: "Un événement de ce genre est déjà en cours ou prévu.", argent_insuffisant: "Il n'a pas autant d'argent.",
    or_insuffisant: "Il n'a pas autant d'or.", quantite_insuffisante: "Il n'en a pas autant.", mfa_verification_failed: "Code incorrect.",
    invalid_code: "Code incorrect.", mfa_challenge_expired: "Code expiré : tape le nouveau."
  });
  const FACTIONS = { givre: "Givre", sylve: "Sylve", marais: "Marais", steppe: "Steppe", cote: "Côte", ombre: "Ombre" };
  const ACTIONS = { donner: "Don ou retrait", progresser: "Progression", don_annuler: "Don annulé", faction: "Points de faction", avertir: "Avertissement",
    suspendre: "Suspension", lever: "Suspension levée", pseudo: "Pseudo changé", commerce: "Commerce", supprimer_compte: "Compte supprimé",
    annonce_retirer: "Annonce retirée", ordre_annuler: "Ordre d'or annulé", signalement: "Signalement classé", message: "Message à tous",
    message_retirer: "Message retiré", evenement: "Événement lancé", evenement_arreter: "Événement arrêté", maintenance: "Maintenance", reglage: "Réglage changé" };
  const GENRES = { achat: "Achat", vente: "Vente", mise_en_vente: "Mise en vente", retrait: "Retrait", expiration: "Expirée", encaissement: "Encaissement",
    or_achat: "Achat d'or", or_vente: "Vente d'or", or_ordre: "Ordre d'or", or_annule: "Ordre annulé" };
  const EVTS = { xp: "Expérience", butin: "Butin des monstres", argent: "Argent gagné" };
  const REGLAGES = { hdv_ouvert: "Hôtel des ventes ouvert", hdv_taxe: "Taxe de vente (0,05 = 5 %)", hdv_taxe_vip: "Taxe de vente en VIP", hdv_depot: "Frais de mise en vente",
    hdv_max_annonces: "Annonces par joueur", commerce_heures: "Heures de jeu avant de commercer", or_jour: "Or gagnable par jour (contrôle)",
    credit_heure: "Richesse admise par heure (contrôle)", faction_jour: "Points de faction par jour", faction_delai: "Jours entre deux factions" };

  // La session du panneau reste à part du compte du site et disparaît avec l'onglet
  const c = window.VAELMYR_CONFIG;
  const db = window.supabase.createClient(c.supabaseUrl, c.supabaseCle, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storage: window.sessionStorage, storageKey: "vaelmyr-admin" }
  });
  V.db = () => db;
  let catalogue = new Map(), lignes = [];

  // ------------------------------------------------------------------ entrée : mot de passe, puis code
  const entree = $("#entree"), msg = $("#msg-entree");
  const champ = (label, attrs) => el("div", { class: "champ" }, el("label", { for: attrs.id, texte: label }), el("input", Object.assign({ type: "text" }, attrs)));
  function formulaire(titre, contenu, bouton, action) {
    const b = el("button", { class: "btn btn-or", type: "submit", texte: bouton });
    const f = el("form", { class: "formulaire", onsubmit: (e) => {
      e.preventDefault();
      V.occupe(b, async () => { V.message(msg, ""); try { await action(); } catch (x) { V.message(msg, V.messageErreur(x), "erreur"); } });
    } }, el("h1", { texte: titre }), contenu, b);
    V.vider(entree).append(f);
    const i = $("input", f);
    if (i) i.focus();
  }
  function verrouiller(texte) {
    $("#vue-panneau").hidden = true; V.vider($("#vue-panneau"));
    V.$$("dialog").forEach((d) => d.remove());
    $("#tete").hidden = true; $("#vue-entree").hidden = false;
    entrer().then(() => { if (texte) V.message(msg, texte, "info"); });
  }
  async function entrer() {
    const s = (await db.auth.getSession()).data.session;
    if (!s) { demanderMotDePasse(); return; }
    let refus;
    try { refus = (await V.rpc("admin_moi")).refus; } catch (e) { demanderMotDePasse(); V.message(msg, V.messageErreur(e), "erreur"); return; }
    if (refus === null) { ouvrir(); return; }
    if (refus !== "code_requis") {
      await db.auth.signOut({ scope: "local" });
      demanderMotDePasse(); V.message(msg, V.messageErreur(refus), "erreur"); return;
    }
    const f = await db.auth.mfa.listFactors();
    if (f.error) throw f.error;
    if (f.data.totp.length) demanderCode(f.data.totp[0].id);
    else await installerCode(f.data.all);
  }
  function demanderMotDePasse() {
    formulaire("Administration", [champ("E-mail", { id: "a-email", type: "email", autocomplete: "username", required: true }),
      champ("Mot de passe", { id: "a-mdp", type: "password", autocomplete: "current-password", required: true })], "Continuer", async () => {
      const r = await db.auth.signInWithPassword({ email: $("#a-email").value.trim(), password: $("#a-mdp").value });
      if (r.error) throw r.error;
      await entrer();
    });
  }
  const champCode = () => champ("Code à 6 chiffres", { id: "a-code", inputmode: "numeric", autocomplete: "one-time-code", pattern: "[0-9 ]{6,7}", maxlength: 7, required: true });
  async function verifierCode(id) {
    const r = await db.auth.mfa.challengeAndVerify({ factorId: id, code: $("#a-code").value.replace(/\s/g, "") });
    if (r.error) { $("#a-code").value = ""; throw r.error; }
    await entrer();
  }
  function demanderCode(id) {
    formulaire("Code du téléphone", [el("p", { class: "meta", texte: "Ouvre ton application de codes et tape le code de Vaelmyr." }), champCode()], "Entrer", () => verifierCode(id));
  }
  async function installerCode(facteurs) {
    for (const f of facteurs.filter((x) => x.status === "unverified")) await db.auth.mfa.unenroll({ factorId: f.id }); // essais abandonnés
    const r = await db.auth.mfa.enroll({ factorType: "totp", friendlyName: "Panneau admin", issuer: "Vaelmyr" });
    if (r.error) throw r.error;
    formulaire("Relie ton téléphone", [
      el("p", { texte: "À faire une seule fois. Dans une application de codes (Google Authenticator, Microsoft Authenticator…), choisis « Ajouter » et scanne cette image :" }),
      el("img", { class: "adm-qr", src: "data:image/svg+xml," + encodeURIComponent(r.data.totp.qr_code.replace(/^data:[^,]*,/, "")), alt: "Code à scanner avec l'application du téléphone" }),
      el("p", { class: "meta" }, "Sur le même téléphone ? Entre cette clé à la main : ", el("span", { class: "adm-cle", texte: r.data.totp.secret })),
      el("p", { class: "meta", texte: "Garde aussi cette clé sur papier : elle permet de retrouver tes codes si tu changes de téléphone. Ne la donne à personne." }),
      champCode()], "Relier et entrer", () => verifierCode(r.data.id));
  }
  $("#quitter").addEventListener("click", async () => { await db.auth.signOut({ scope: "local" }); verrouiller(); }); // « local » : ne ferme pas le jeu
  let dernierGeste = Date.now();
  ["pointerdown", "keydown"].forEach((e) => addEventListener(e, () => { dernierGeste = Date.now(); }, { passive: true }));
  setInterval(async () => {
    if (!$("#tete").hidden && Date.now() - dernierGeste > 30 * 60000) { await db.auth.signOut({ scope: "local" }); verrouiller("Déconnecté après 30 minutes sans rien toucher."); }
  }, 20000);

  // ------------------------------------------------------------------ appels
  async function voir(vue, p) {
    try { return (await V.rpc("admin_voir", { p_vue: vue, p: p || {} })).r; }
    catch (e) { if (["code_requis", "non_connecte", "acces_refuse"].includes(e.code) || e.code === "PGRST301" || e.code === "PGRST303") verrouiller(V.messageErreur(e)); throw e; }
  }
  /** Fenêtre d'action. champs : éléments ; lire() rend les paramètres ; confirmer : mot à retaper pour une action grave. */
  function agir(o) {
    const requete = V.uuid(), retour = el("div", { class: "message bloc", role: "status", hidden: true });
    const d = el("dialog", { class: "adm-boite", "aria-label": o.titre });
    const b = el("button", { type: "submit", class: "btn " + (o.confirmer ? "btn-danger" : "btn-or"), texte: o.bouton || "Valider" });
    const mot = o.confirmer ? champ("Pour confirmer, tape : " + o.confirmer, { id: "d-mot", autocomplete: "off", spellcheck: "false", required: true }) : null;
    let id = requete;
    d.append(el("form", { class: "formulaire", onsubmit: (e) => {
      e.preventDefault();
      V.occupe(b, async () => {
        const p = Object.assign({}, o.base, o.lire ? o.lire() : {});
        if (mot) p.confirmation = $("input", mot).value;
        try { await V.rpc("admin_agir", { p_action: o.action, p: p, p_request: id }); }
        catch (x) {
          V.message(retour, V.messageErreur(x), "erreur");
          if (V.ERREURS[x.code]) id = V.uuid(); // refus net : nouvelle demande. Réseau coupé : on garde le numéro, l'action ne se fera qu'une fois
          if (x.code === "code_requis") { d.remove(); verrouiller(V.messageErreur(x)); }
          return;
        }
        d.remove(); V.toast(o.fait || "C'est fait.", "ok"); if (o.apres) o.apres();
      });
    } }, el("h2", { texte: o.titre }), o.texte ? el("p", { class: o.confirmer ? "adm-grave" : "meta", texte: o.texte }) : null, o.champs || null, mot, retour,
    el("div", { class: "boite-actions" }, el("button", { type: "button", class: "btn btn-discret", texte: "Annuler", onclick: () => d.remove() }), b)));
    d.addEventListener("cancel", () => setTimeout(() => d.remove(), 0));
    document.body.append(d); d.showModal();
  }
  const val = (id) => $("#" + id).value, num = (id) => Math.floor(Number(val(id)) || 0);
  const nombre = (label, id, v, min, max) => champ(label, { id: id, type: "number", value: v, min: min, max: max, step: 1, required: true });
  const choix = (label, id, options, v) => el("div", { class: "champ" }, el("label", { for: id, texte: label }),
    el("select", { id: id }, options.map((o) => el("option", { value: o[0], selected: o[0] === v, texte: o[1] }))));
  const zone = (label, id, max) => el("div", { class: "champ" }, el("label", { for: id, texte: label }), el("textarea", { id: id, rows: 3, maxlength: max || 400, required: true }));
  const motif = (oblige) => champ(oblige ? "Raison (le joueur la verra)" : "Note pour l'historique (facultatif)", { id: "d-motif", maxlength: 300, required: !!oblige });
  const btn = (texte, f, classe) => el("button", { type: "button", class: "btn btn-petit " + (classe || "btn-contour"), texte: texte, onclick: f });

  function table(titres, rangs, vide) {
    if (!rangs.length) return el("p", { class: "vide-texte", texte: vide || "Rien ici." });
    return el("div", { class: "adm-table" }, el("table", null, el("thead", null, el("tr", null, titres.map((t) => el("th", { scope: "col", texte: t })))),
      el("tbody", null, rangs.map((r) => el("tr", null, r.map((x) => el("td", { class: typeof x === "number" ? "n" : null }, typeof x === "number" ? N(x) : x)))))));
  }
  const nomObjet = (id) => { const i = catalogue.get(id); return i ? i.name + (i.tier ? " T" + i.tier : "") : id || ""; };
  // Enchantement (fin de l'identifiant) et usure (Wear dans le jeu : une valeur par exemplaire abîmé, absent = neuf)
  const niveauEnch = (id) => Number((/_e([1-4])$/.exec(id || "") || [0, 0])[1]);
  const pourcents = (l) => (Array.isArray(l) ? l : l === undefined || l === null ? [] : [l]).map((x) => Math.min(100, Math.max(0, Math.ceil(Number(x) - 0.001)))).filter((x) => x < 100).sort((a, b) => a - b);
  function tuile(item, id, qte, usure) {
    const v = V.vignette(item, id, qte), u = pourcents(usure), n = niveauEnch(id);
    if (n) v.append(el("span", { class: "ench e" + n, texte: "+" + n }));
    if (u.length) { v.append(el("span", { class: "usure" + (u[0] <= 25 ? " bas" : ""), texte: u[0] + " %" })); v.title += ", durabilité " + u.map((x) => x + " %").join(", "); v.setAttribute("aria-label", v.title); }
    return v;
  }
  const EMPLACEMENTS = { weapon: "Arme", offhand: "Main gauche", head: "Tête", armor: "Torse", feet: "Pieds" };
  const ELEMENTS = { water: "Eau", air: "Air", fire: "Feu", cosmic: "Cosmique", earth: "Terre", storm: "Tempête" };
  const lienJoueur = (id, pseudo) => id && pseudo ? el("button", { type: "button", class: "adm-lien", texte: pseudo, onclick: () => aller("joueurs", { id: id }) }) : (pseudo || "compte supprimé");
  const suspendu = (d) => d && new Date(d) > new Date();
  const jusqua = (d) => String(d).startsWith("9999") ? "définitivement" : "jusqu'au " + V.dateHeure(d);
  function details(d) {
    return Object.keys(d || {}).map((k) => k + " : " + (k === "quoi" && catalogue.has(d[k]) ? nomObjet(d[k]) : typeof d[k] === "object" && d[k] ? JSON.stringify(d[k]) : d[k])).join(" · ");
  }
  function texteDon(d) {
    const k = Object.keys(d)[0], v = d[k];
    return { niveau: "niveau " + v, vip_points: "+" + v + " points VIP", vip_jours: v + " jours de VIP", vip_fin: "fin du VIP", reparer: "remise à neuf", enchanter: k === "enchanter" ? "enchantement +" + v.niveau + " (" + EMPLACEMENTS[v.emplacement] + ")" : "", passe_xp: "+" + v + " XP de passe",
      titre: "titre " + (L.titres[v] || v), skin: "tenue " + (L.skins[v] || v), collection: "passe : " + (L.collection[v] || v),
      maitrise: k === "maitrise" ? "maîtrise " + v.ligne + " T" + v.tier + " niveau " + v.niveau : "" }[k] || k;
  }

  // ------------------------------------------------------------------ rubriques
  const RUBRIQUES = [["tableau", "Tableau de bord"], ["joueurs", "Joueurs"], ["hdv", "Hôtel des ventes"], ["triche", "Triche"], ["jeu", "Jeu"], ["journal", "Historique"]];
  RUBRIQUES.forEach((r) => $("#rubriques").append(el("button", { type: "button", role: "tab", id: "r-" + r[0], "aria-selected": "false", texte: r[1], onclick: () => aller(r[0]) })));
  const vues = {};
  let tour = 0;
  async function aller(nom, p) {
    const t = ++tour, page = $("#vue-panneau");
    V.$$("[role=tab]", $("#rubriques")).forEach((b) => b.setAttribute("aria-selected", String(b.id === "r-" + nom)));
    V.vider(page).append(el("p", { class: "meta" }, el("span", { class: "chargement" }), " Chargement…"));
    let contenu;
    try { contenu = await vues[nom](p || {}); }
    catch (e) { contenu = [el("div", { class: "message message-erreur", texte: V.messageErreur(e) }), btn("Réessayer", () => aller(nom, p))]; }
    if (t === tour) { V.vider(page); (Array.isArray(contenu) ? contenu : [contenu]).forEach((x) => { if (x) page.append(x); }); scrollTo(0, 0); }
  }
  async function ouvrir() {
    $("#vue-entree").hidden = true; $("#tete").hidden = false; $("#vue-panneau").hidden = false; dernierGeste = Date.now();
    try {
      catalogue = await V.catalogue();
      const r = await db.from("items").select("ligne,name,tier").neq("ligne", "").not("id", "like", "%\\_e_").order("tier").limit(1000);
      const vus = new Map(); (r.data || []).forEach((i) => { if (!vus.has(i.ligne)) vus.set(i.ligne, i.name); });
      lignes = Array.from(vus).sort((a, b) => a[1].localeCompare(b[1], "fr"));
    } catch (e) { V.toast("La liste des objets n'a pas pu être chargée.", "erreur"); }
    aller("tableau");
  }
  /** Barre de recherche + pages. rendre(lignes) construit la liste. */
  function liste(vue, p, indice, extra, rendre) {
    const zoneListe = el("div"), r = el("input", { type: "search", placeholder: indice, "aria-label": indice, value: p.recherche || "" });
    let page = 0, filtre = p.filtre || "";
    async function charger() {
      V.vider(zoneListe).append(el("p", { class: "meta" }, "Chargement…"));
      try {
        const d = await voir(vue, Object.assign({}, p, { recherche: r.value, page: page, filtre: filtre }));
        const n = Array.isArray(d) ? d.length : Math.max(d.annonces.length, d.ordres.length);
        V.vider(zoneListe).append(...[].concat(rendre(d, charger)), el("div", { class: "adm-outils" }, page ? btn("Page précédente", () => { page--; charger(); }) : null, n === 50 ? btn("Page suivante", () => { page++; charger(); }) : null));
      } catch (e) { V.vider(zoneListe).append(el("div", { class: "message message-erreur", texte: V.messageErreur(e) })); }
    }
    charger();
    return [el("form", { class: "adm-outils", onsubmit: (e) => { e.preventDefault(); page = 0; charger(); } }, r, el("button", { class: "btn btn-contour btn-petit", type: "submit", texte: "Chercher" }),
      extra ? extra((f) => { filtre = f; page = 0; charger(); }) : null), zoneListe];
  }

  vues.tableau = async () => {
    const d = await voir("tableau"), max = Math.max(1, ...d.par_jour.map((j) => j.n));
    const chiffre = (n, t) => el("div", null, el("b", { texte: typeof n === "number" ? N(n) : n }), el("span", { texte: t }));
    return [el("h1", { texte: "Tableau de bord" }), el("div", { class: "adm-chiffres" }, chiffre(d.en_jeu, "en jeu maintenant"), chiffre(d.comptes, "comptes"), chiffre(d.comptes_7j, "nouveaux en 7 jours"),
      chiffre(d.actifs_7j, "ont joué en 7 jours"), chiffre(d.personnages, "personnages"), chiffre(d.signalements, "signalements à voir"), chiffre(d.suspendus, "suspendus"), chiffre(d.annonces, "annonces en vente"),
      chiffre(d.ventes_7j, "achats en 7 jours"), chiffre(Number(d.argent), "argent des héros"), chiffre(Number(d.or), "or des héros"),
      chiffre(Math.round(d.base_octets / 1048576) + " Mo", "utilisés sur " + Math.round(d.base_max / 1048576) + " Mo (" + Math.round(100 * d.base_octets / d.base_max) + " %)")),
      el("h2", { texte: "Nouveaux comptes, 14 derniers jours" }),
      el("div", { class: "adm-barres" }, d.par_jour.map((j) => { const b = el("i"); b.style.height = 78 * j.n / max + "%"; return el("div", { title: V.date(j.jour) + " : " + j.n }, el("span", { texte: j.n || "" }), b, el("span", { texte: String(j.jour).slice(8) })); })),
      el("h2", { texte: "En jeu" }), table(["Joueur", "Personnage", "Niveau", "Version du jeu"], d.joueurs_en_jeu.map((j) => [lienJoueur(j.id, j.pseudo), j.perso || "", j.niveau || "", j.version || ""]), "Personne en ce moment.")];
  };

  vues.joueurs = async (p) => p.id ? ficheJoueur(p.id) : [el("h1", { texte: "Joueurs" }), ...liste("joueurs", p, "Pseudo, personnage ou e-mail exact",
    (f) => { const s = el("select", { "aria-label": "Filtre", onchange: () => f(s.value) }, [["", "Tous"], ["en_jeu", "En jeu"], ["suspendus", "Suspendus"]].map((o) => el("option", { value: o[0], texte: o[1] }))); return s; },
    (d) => table(["Joueur", "État", "Personnages", "Dernière partie", "Inscrit le"], d.map((j) => [lienJoueur(j.id, j.pseudo),
      suspendu(j.banned_until) ? el("span", { class: "pastille pastille-rouge", texte: "Suspendu" }) : j.en_jeu ? el("span", { class: "pastille pastille-teal", texte: "En jeu" }) : j.role === "admin" ? "Admin" : "",
      j.persos.map((c) => c.nom + " (" + (V.HEROS[c.heros] || {}).nom + " " + c.niveau + ")").join(", "), V.dateHeure(j.derniere_sync), V.date(j.created_at)]), "Aucun joueur trouvé."))];

  // ------------------------------------------------------------------ fiche d'un joueur
  async function ficheJoueur(id) {
    const j = await voir("joueur", { id: id }), recharger = () => aller("joueurs", { id: id }), base = { id: id }, jeu = j.jeu || {}, joue = !!jeu.derniere_sync;
    const grille = (objets, lieu, perso, usures) => objets.length ? el("div", { class: "adm-objets" }, V.trierObjets(objets, catalogue).map((o) => el("button", { type: "button", class: "choix-objet",
      "aria-label": nomObjet(o.item_id) + ", " + N(o.qty), onclick: () => donnerObjet(lieu, perso, o, (usures || {})[o.item_id]) }, tuile(o.item, o.item_id, Number(o.qty), (usures || {})[o.item_id])))) : el("p", { class: "vide-texte", texte: "Vide." });
    function donnerObjet(lieu, perso, o, usure) {
      const uses = pourcents(usure), enchantable = !o && Array.from(catalogue.keys()).some(niveauEnch);
      let choisi = o ? o.item_id : "";
      const resultats = el("div", { class: "adm-resultats" });
      function chercher() {
        const t = val("d-cherche").toLowerCase().split(/\s+/).filter(Boolean);
        V.vider(resultats).append(...Array.from(catalogue.values()).filter((i) => !niveauEnch(i.id) && t.every((x) => (i.name + " t" + i.tier).toLowerCase().includes(x))).slice(0, 30)
          .map((i) => el("button", { type: "button", "aria-pressed": String(i.id === choisi), onclick: () => { choisi = i.id; chercher(); } }, V.vignette(i, i.id, 0), i.name + " T" + i.tier)));
      }
      agir({ titre: o ? nomObjet(o.item_id) : "Donner un objet", texte: (lieu === "banque" ? "Banque de " + j.pseudo : "Sac de " + perso.nom) + (o ? " : il en a " + N(o.qty) + (uses.length ? ", dont " + uses.length + (uses.length > 1 ? " usés (" : " usé (") + uses.map((x) => x + " %").join(", ") + ")" : "") + "." : "."), action: "donner", apres: recharger,
        fait: jeu.en_jeu ? "C'est fait. Le joueur le verra dans les 2 minutes." : "C'est fait. Il le trouvera en ouvrant le jeu.",
        champs: [o ? null : champ("Chercher un objet (ex. : épée t6)", { id: "d-cherche", type: "search", autocomplete: "off", oninput: chercher }), o ? null : resultats, enchantable ? choix("Enchantement (armes et armures)", "d-e", [["0", "Aucun"], ["1", "+1"], ["2", "+2"], ["3", "+3"], ["4", "+4"]]) : null, nombre("Quantité (avec un « - » pour retirer)", "d-qte", 1, -1000000, 1000000), motif()],
        lire: () => ({ id: id, perso: perso ? perso.id : null, lieu: lieu, quoi: choisi && enchantable && num("d-e") ? choisi + "_e" + num("d-e") : choisi, qte: num("d-qte"), motif: val("d-motif") }) });
      if (!o) chercher();
    }
    const monnaie = (perso, quoi) => agir({ titre: quoi === "or" ? "Or de " + perso.nom : "Argent de " + perso.nom, texte: "Il en a " + N(quoi === "or" ? perso.or : perso.argent) + ".", action: "donner", apres: recharger,
      champs: [nombre("Montant (avec un « - » pour retirer)", "d-qte", 1000, quoi === "or" ? -1000000 : -9999999999999, quoi === "or" ? 1000000 : 1000000000), motif()], lire: () => ({ id: id, perso: perso.id, quoi: quoi, qte: num("d-qte"), motif: val("d-motif") }) });
    function progresser(perso, quoi, titre, champs, lire) {
      agir({ titre: titre + " : " + perso.nom, texte: "Le jeu applique ce changement à partir de la version 0.8.0. Avec une version plus ancienne, le don attend sans se perdre.", action: "progresser", apres: recharger, champs: [champs, motif()],
        lire: () => Object.assign({ id: id, perso: perso.id, quoi: quoi, motif: val("d-motif") }, lire()) });
    }
    const enchantables = (c) => Object.keys(EMPLACEMENTS).filter((s) => c.equipement[s] && catalogue.has(c.equipement[s].replace(/_e[1-4]$/, "") + "_e1"));
    const options = (o) => Object.entries(o).sort((a, b) => a[1].localeCompare(b[1], "fr"));
    const carte = (c) => el("div", { class: "adm-perso" }, el("h3", { texte: c.nom }),
      el("p", { class: "meta", texte: [(V.HEROS[c.heros] || {}).nom, "niveau " + c.niveau, N(c.rp) + " RP", N(c.argent) + " argent", N(c.or) + " or", c.vip ? "VIP " + c.vip + (c.premium_until && new Date(c.premium_until) > new Date() ? " " + jusqua(c.premium_until) : " (terminé)") : "sans VIP",
        c.faction.faction ? "faction " + FACTIONS[c.faction.faction] + " rang " + c.faction.rang + " (" + N(c.faction.points) + " points)" : "sans faction", c.passe.saison ? "passe : " + N(c.passe.xp) + " XP" : null, c.guilde ? "guilde " + c.guilde : null].filter(Boolean).join(" · ") }),
      el("div", { class: "adm-outils" }, btn("Objet", () => donnerObjet("sac", c)), btn("Argent", () => monnaie(c, "argent")), btn("Or", () => monnaie(c, "or")),
        btn("Niveau", () => progresser(c, "niveau", "Niveau", nombre("Nouveau niveau", "d-v", c.niveau, 1, 60), () => ({ valeur: num("d-v") }))),
        btn("Maîtrise", () => progresser(c, "maitrise", "Maîtrise d'équipement", [choix("Pièce", "d-l", lignes), nombre("Rang (T1 à T12)", "d-t", 1, 1, 12), nombre("Niveau de maîtrise", "d-v", 1, 1, 100)], () => ({ ligne: val("d-l"), tier: num("d-t"), valeur: num("d-v") }))),
        c.faction.faction ? btn("Faction", () => agir({ titre: "Points de faction : " + c.nom, action: "faction", apres: recharger, champs: [nombre("Total des points", "d-v", c.faction.points, 0, 1000000), motif()], lire: () => ({ id: id, perso: c.id, valeur: num("d-v"), motif: val("d-motif") }) })) : null,
        btn("VIP", () => progresser(c, "vip_jours", "Jours de VIP", nombre("Jours à ajouter", "d-v", 7, 1, 3650), () => ({ valeur: num("d-v") }))),
        btn("Points VIP", () => progresser(c, "vip_points", "Points VIP", nombre("Points à ajouter", "d-v", 750, 1, 1000000), () => ({ valeur: num("d-v") }))),
        c.vip ? btn("Fin du VIP", () => progresser(c, "vip_fin", "Arrêter le VIP", null, () => ({}))) : null,
        btn("Passe : XP", () => progresser(c, "passe_xp", "XP du passe", nombre("XP à ajouter", "d-v", 500, 1, 1000000), () => ({ valeur: num("d-v") }))),
        btn("Passe : récompense", () => progresser(c, "collection", "Récompense du passe", choix("Récompense", "d-v", options(L.collection)), () => ({ valeur: val("d-v") }))),
        Object.keys(c.usure_portee).length || Object.keys(c.usure_sac).length || c.gemmes.some((g) => pourcents(g.dur).length) ? btn("Remettre à neuf", () => progresser(c, "reparer", "Remettre à neuf (pièces portées, sac et gemmes)", null, () => ({}))) : null,
        enchantables(c).length ? btn("Enchantement", () => progresser(c, "enchanter", "Enchantement d'une pièce portée", [choix("Pièce", "d-l", enchantables(c).map((s) => [s, EMPLACEMENTS[s] + " : " + nomObjet(c.equipement[s])])),
          choix("Niveau", "d-v", [["0", "Aucun"], ["1", "+1"], ["2", "+2"], ["3", "+3"], ["4", "+4"]], "1")], () => ({ emplacement: val("d-l"), valeur: num("d-v") }))) : null,
        btn("Titre", () => progresser(c, "titre", "Titre", choix("Titre", "d-v", options(L.titres)), () => ({ valeur: val("d-v") }))),
        btn("Tenue", () => progresser(c, "skin", "Tenue", choix("Tenue", "d-v", options(L.skins)), () => ({ valeur: val("d-v") })))),
      el("h4", { texte: "Équipement" }), el("div", { class: "adm-objets" }, Object.keys(c.equipement).filter((s) => c.equipement[s]).map((s) => tuile(catalogue.get(c.equipement[s]), c.equipement[s], 0, c.usure_portee[s]))),
      c.gemmes.length ? el("details", null, el("summary", { texte: "Gemmes serties ou rangées (" + c.gemmes.length + ")" }), table(["Gemme", "Taille", "Niveau", "Durabilité"],
        c.gemmes.map((g) => [ELEMENTS[g.element] || g.element || "", g.size === "big" ? "Grosse" : "Petite", Number(g.level) || 1, (pourcents(g.dur)[0] ?? 100) + " %"]))) : null,
      el("details", { open: true }, el("summary", { texte: "Sac (" + c.sac.length + ")" }), grille(c.sac, "sac", c, c.usure_sac)));
    const s = suspendu(j.banned_until);
    return [btn("← Tous les joueurs", () => aller("joueurs")), el("h1", { texte: j.pseudo }),
      s ? el("div", { class: "message message-erreur", texte: "Suspendu " + jusqua(j.banned_until) + (j.ban_raison ? " : " + j.ban_raison : "") }) : null,
      el("p", { class: "meta", texte: [j.role === "admin" ? "administrateur" : null, j.email, "inscrit le " + V.date(j.created_at), joue ? "dernière partie " + V.dateHeure(jeu.derniere_sync) + ", " + jeu.heures + " h de jeu" : "n'a pas encore joué", jeu.en_jeu ? "EN JEU" : null,
        jeu.version ? "version " + jeu.version : null, jeu.bloque ? "commerce bloqué par toi" : j.commerce === "compte_en_verification" ? "commerce en pause (gains inhabituels)" : null].filter(Boolean).join(" · ") }),
      el("div", { class: "adm-outils" },
        btn("Avertir", () => agir({ titre: "Avertir " + j.pseudo, texte: "Le message s'affiche dans le jeu à partir de la version 0.8.0.", action: "avertir", apres: recharger, champs: zone("Message", "d-texte"), lire: () => ({ id: id, texte: val("d-texte") }) })),
        s ? btn("Lever la suspension", () => agir({ titre: "Lever la suspension de " + j.pseudo, action: "lever", base: base, apres: recharger, champs: motif(), lire: () => ({ motif: val("d-motif") }) }))
          : j.role !== "admin" ? btn("Suspendre", () => agir({ titre: "Suspendre " + j.pseudo, texte: "Il ne pourra plus jouer en ligne ni commercer.", action: "suspendre", confirmer: j.pseudo, bouton: "Suspendre", apres: recharger,
            champs: [choix("Durée", "d-j", [["1", "1 jour"], ["3", "3 jours"], ["7", "7 jours"], ["30", "30 jours"], ["0", "Définitif"]], "3"), motif(true)], lire: () => ({ id: id, jours: num("d-j"), motif: val("d-motif") }) }), "btn-danger") : null,
        joue ? btn(jeu.bloque ? "Rouvrir le commerce" : "Bloquer le commerce", () => agir({ titre: (jeu.bloque ? "Rouvrir" : "Bloquer") + " le commerce de " + j.pseudo, action: "commerce", base: { id: id, etat: jeu.bloque ? "rouvrir" : "bloquer" }, apres: recharger, champs: motif(), lire: () => ({ motif: val("d-motif") }) })) : null,
        joue && !jeu.bloque && j.commerce === "compte_en_verification" ? btn("Rouvrir le commerce", () => agir({ titre: "Rouvrir le commerce de " + j.pseudo, texte: "Ses gains inhabituels sont acceptés.", action: "commerce", base: { id: id, etat: "rouvrir" }, apres: recharger })) : null,
        btn("Changer le pseudo", () => agir({ titre: "Pseudo de " + j.pseudo, action: "pseudo", apres: recharger, champs: [champ("Nouveau pseudo", { id: "d-texte", minlength: 3, maxlength: 16, required: true }), motif()], lire: () => ({ id: id, texte: val("d-texte"), motif: val("d-motif") }) })),
        btn("Lien de nouveau mot de passe", async () => { const r = await db.auth.resetPasswordForEmail(j.email, { redirectTo: location.origin + location.pathname.replace(/[^/]*$/, "") + "compte.html" }); V.toast(r.error ? V.messageErreur(r.error) : "E-mail envoyé à " + j.email, r.error ? "erreur" : "ok"); }),
        j.role !== "admin" ? btn("Supprimer le compte", () => agir({ titre: "Supprimer " + j.pseudo, texte: "Compte, personnages, banque et annonces disparaissent pour toujours. Personne ne pourra les récupérer.", action: "supprimer_compte", confirmer: j.pseudo, bouton: "Supprimer pour toujours", apres: () => aller("joueurs"),
          champs: champ("Raison (gardée dans l'historique)", { id: "d-motif", maxlength: 300, required: true }), lire: () => ({ id: id, motif: val("d-motif") }) }), "btn-danger") : null),
      j.dons_en_attente.length ? el("h2", { texte: "Dons en attente du joueur" }) : null,
      j.dons_en_attente.length ? table(["Don", "Depuis", ""], j.dons_en_attente.map((d) => [texteDon(d.delta), V.dateHeure(d.at), btn("Annuler", () => agir({ titre: "Annuler ce don", action: "don_annuler", base: { id: id, num: d.id }, apres: recharger }))])) : null,
      el("h2", { texte: "Personnages" }), ...(j.persos.length ? j.persos.map(carte) : [el("p", { class: "vide-texte", texte: "Aucun personnage en ligne." })]),
      el("h2", { texte: "Banque commune" }), el("p", { class: "meta", texte: N(j.banque.coffres) + " coffre(s) · à encaisser : " + N(j.banque.gains) + " argent, " + N(j.banque.or_gains) + " or" }),
      joue ? el("div", { class: "adm-outils" }, btn("Donner un objet", () => donnerObjet("banque", null))) : null, grille(j.banque_objets, "banque", null, j.banque_usure),
      el("details", null, el("summary", { texte: "Achats et ventes (" + j.historique.length + ")" }), table(["Quand", "Quoi", "Objet", "Quantité", "Montant"], j.historique.map((h) => [V.dateHeure(h.at), GENRES[h.kind], nomObjet(h.item_id), h.qty || "", h.amount]))),
      el("details", null, el("summary", { texte: "Signalements (" + j.signalements.length + ")" }), table(["Quand", "Type", "Détail", "Décision"], j.signalements.map((r) => [V.dateHeure(r.created_at), r.kind, details(r.detail), r.decision || "à voir"]))),
      el("details", null, el("summary", { texte: "Avertissements (" + j.messages.length + ")" }), table(["Quand", "Message"], j.messages.map((m) => [V.dateHeure(m.at), m.texte]))),
      el("details", null, el("summary", { texte: "Tes actions sur ce compte (" + j.journal.length + ")" }), table(["Quand", "Action", "Détail", "Raison"], j.journal.map((g) => [V.dateHeure(g.at), ACTIONS[g.action], details(g.details), g.motif || ""])))];
  }

  vues.hdv = async (p) => [el("h1", { texte: "Hôtel des ventes" }), ...liste("hdv", p, "Objet, vendeur ou pseudo", null, (d, recharger) => [
    el("h2", { texte: "Annonces en cours" }), table(["Objet", "Reste", "Prix pièce", "Vendeur", "Compte", "Fin", ""], d.annonces.map((a) => [nomObjet(a.item_id), a.qty_remaining, a.unit_price, a.seller_name, lienJoueur(a.compte, a.pseudo), V.dateHeure(a.expires_at),
      el("div", { class: "adm-outils" }, btn("Retirer", () => agir({ titre: "Retirer l'annonce", texte: "Le lot revient dans la banque du vendeur.", action: "annonce_retirer", base: { id: a.id }, apres: recharger, champs: motif(), lire: () => ({ motif: val("d-motif") }) })),
        btn("Confisquer", () => agir({ titre: "Confisquer le lot", texte: "Le vendeur perd ces objets.", action: "annonce_retirer", base: { id: a.id, confisquer: true }, confirmer: a.pseudo, bouton: "Confisquer", apres: recharger, champs: motif(), lire: () => ({ motif: val("d-motif") }) }), "btn-danger"))]), "Aucune annonce."),
    el("h2", { texte: "Ordres d'or" }), table(["Sens", "Or", "Prix", "Personnage", "Compte", ""], d.ordres.map((o) => [o.sens === "achat" ? "Achète" : "Vend", o.qte_restante, o.prix, o.nom, lienJoueur(o.compte, o.pseudo),
      btn("Annuler", () => agir({ titre: "Annuler cet ordre", texte: "Ce qui était engagé est rendu au joueur.", action: "ordre_annuler", base: { id: o.id }, apres: recharger }))]), "Aucun ordre.")]),
    el("h2", { texte: "Historique des échanges" }), ...liste("echanges", {}, "Objet, personnage ou pseudo", null, (d) => table(["Quand", "Quoi", "Objet", "Quantité", "Montant", "Personnage", "Compte"],
      d.map((h) => [V.dateHeure(h.at), GENRES[h.kind], nomObjet(h.item_id), h.qty || "", h.amount, h.character_name || "", lienJoueur(h.compte, h.pseudo)]), "Aucun échange."))];

  vues.triche = async (p) => [el("h1", { texte: "Comptes signalés" }), el("p", { class: "meta", texte: "Le contrôle automatique peut se tromper : regarde la fiche du joueur avant de décider." }),
    el("div", { class: "adm-outils" }, btn(p.tous ? "Seulement les nouveaux" : "Voir aussi les anciens", () => aller("triche", { tous: !p.tous }))),
    ...liste("signalements", p, "", null, (d, recharger) => table(["Quand", "Joueur", "Type", "Détail", "Décision"], d.map((r) => [V.dateHeure(r.created_at), lienJoueur(r.compte, r.pseudo), r.kind, details(r.detail),
      r.traite_le ? r.decision : btn("Classer", () => agir({ titre: "Classer ce signalement", texte: "Pour punir, ouvre d'abord la fiche du joueur.", action: "signalement", base: { num: r.id }, apres: recharger, champs: champ("Ta décision", { id: "d-motif", value: "fausse alerte", maxlength: 200, required: true }), lire: () => ({ motif: val("d-motif") }) }))]), "Aucun signalement."))
      .filter((x) => x.tagName !== "FORM")];

  vues.jeu = async () => {
    const d = await voir("jeu"), recharger = () => aller("jeu"), m = d.maintenance, maintenant = new Date();
    return [el("h1", { texte: "Jeu" }), el("p", { class: "meta", texte: "Les messages et les événements s'affichent dans le jeu à partir de la version 0.8.0. La maintenance ferme l'entrée à toutes les versions." }),
      el("h2", { texte: "Messages à tous les joueurs" }), btn("Envoyer un message", () => agir({ titre: "Message à tous", action: "message", bouton: "Envoyer", apres: recharger, champs: [zone("Message", "d-texte"), nombre("Visible pendant (heures)", "d-h", 24, 1, 720)], lire: () => ({ texte: val("d-texte"), heures: num("d-h") }) })),
      table(["Message", "Envoyé", "Jusqu'au", ""], d.messages.map((a) => [a.texte, V.dateHeure(a.at), V.dateHeure(a.expire_le), btn("Retirer", () => agir({ titre: "Retirer ce message", action: "message_retirer", base: { num: a.id }, apres: recharger }))]), "Aucun message en cours."),
      el("h2", { texte: "Événements" }), btn("Lancer un événement", () => agir({ titre: "Nouvel événement", action: "evenement", bouton: "Lancer", apres: recharger, champs: [choix("Quoi", "d-g", Object.entries(EVTS)), choix("Combien", "d-f", [["1.5", "x 1,5"], ["2", "x 2"], ["3", "x 3"]], "2"),
        champ("Nom affiché dans le jeu", { id: "d-texte", value: "Week-end double XP", maxlength: 60, required: true }), nombre("Durée (heures)", "d-h", 48, 1, 744), nombre("Commence dans (minutes)", "d-d", 0, 0, 43200)],
        lire: () => ({ genre: val("d-g"), facteur: val("d-f"), texte: val("d-texte"), heures: num("d-h"), dans_minutes: num("d-d") }) })),
      table(["Nom", "Quoi", "Début", "Fin", ""], d.evenements.map((e) => [e.nom, EVTS[e.genre] + " x " + String(e.facteur).replace(".", ","), V.dateHeure(e.debut), V.dateHeure(e.fin), new Date(e.fin) > maintenant ? btn("Arrêter", () => agir({ titre: "Arrêter « " + e.nom + " »", action: "evenement_arreter", base: { num: e.id }, apres: recharger })) : "terminé"]), "Aucun événement."),
      el("h2", { texte: "Maintenance" }), el("p", { texte: m.actif ? "Le jeu en ligne est fermé. Message : " + (m.message || "aucun") : "Le jeu est ouvert." }),
      m.actif ? btn("Rouvrir le jeu", () => agir({ titre: "Rouvrir le jeu", action: "maintenance", base: { actif: false }, apres: recharger }), "btn-or")
        : btn("Fermer le jeu", () => agir({ titre: "Mettre en maintenance", texte: "Plus personne n'entre en ligne, sauf toi. L'hôtel des ventes ferme. Les parties en cours sont encore enregistrées.", action: "maintenance", confirmer: "MAINTENANCE", bouton: "Fermer le jeu", apres: recharger,
          champs: champ("Message pour les joueurs", { id: "d-texte", value: "Le jeu revient bientôt.", maxlength: 200 }), lire: () => ({ actif: true, texte: val("d-texte") }) }), "btn-danger"),
      el("h2", { texte: "Réglages" }), table(["Réglage", "Valeur", ""], Object.keys(REGLAGES).filter((k) => k in d.reglages).map((k) => { const v = d.reglages[k], b = typeof v === "boolean";
        return [REGLAGES[k], b ? (v ? "oui" : "non") : String(v).replace(".", ","), btn(b ? (v ? "Fermer" : "Ouvrir") : "Changer", () => agir({ titre: REGLAGES[k], action: "reglage", apres: recharger,
          champs: b ? null : champ("Nouvelle valeur", { id: "d-v", type: "number", step: "any", min: 0, value: v, required: true }), lire: () => ({ cle: k, valeur: b ? !v : Number(val("d-v")) }) }))]; }))];
  };

  vues.journal = async (p) => [el("h1", { texte: "Historique de tes actions" }), el("p", { class: "meta", texte: "Écrit par la base. Personne ne peut le modifier depuis le panneau." }), ...liste("journal", p, "Pseudo", null, (d) => table(["Quand", "Admin", "Action", "Joueur", "Détail", "Raison"],
    d.map((g) => [V.dateHeure(g.at), g.admin || "", ACTIONS[g.action] || g.action, g.action === "supprimer_compte" ? g.cible_nom : g.cible_nom ? lienJoueur(g.cible, g.cible_nom) : "", details(g.details), g.motif || ""]), "Aucune action."))];

  entrer().catch((e) => { demanderMotDePasse(); V.message(msg, V.messageErreur(e), "erreur"); });
})();
