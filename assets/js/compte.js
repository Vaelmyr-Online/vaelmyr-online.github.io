/* =====================================================================
   Vaelmyr Online : « Mon compte »
   Inscription, connexion, personnages, banque, import de sauvegarde, paramètres.
   Le site ne fait que LIRE ses propres données ; toute écriture passe par
   une fonction SQL contrôlée côté serveur (voir vaelmyr-backend).
   ===================================================================== */
(function () {
  "use strict";
  const V = window.V;
  const $ = V.$;

  // Lu avant que Supabase ne nettoie l'adresse (liens reçus par e-mail)
  const hashInitial = location.hash.replace(/^#/, "");
  const paramsHash = new URLSearchParams(hashInitial.indexOf("=") >= 0 ? hashInitial : "");
  const paramsRecherche = new URLSearchParams(location.search);
  let recuperation = paramsHash.get("type") === "recovery";
  // Lien reçu par e-mail pas encore vérifié : jetons gardés pour réessayer si le réseau coupe
  let lienRecu = paramsHash.get("access_token") && paramsHash.get("refresh_token")
    ? { access_token: paramsHash.get("access_token"), refresh_token: paramsHash.get("refresh_token") } : null;
  const codeErreurLien = paramsHash.get("error_code") || paramsRecherche.get("error_code") ||
    (paramsHash.get("error") || paramsRecherche.get("error") ? "lien_invalide" : "");

  const vues = { chargement: $("#vue-chargement"), visiteur: $("#vue-visiteur"), membre: $("#vue-membre") };
  function montrer(nom) {
    Object.keys(vues).forEach((k) => { vues[k].hidden = k !== nom; });
    vues.chargement.setAttribute("aria-busy", String(nom === "chargement"));
  }
  const msgVisiteur = $("#msg-visiteur");

  let db;
  try { db = V.db(); }
  catch (e) {
    montrer("visiteur");
    V.message(msgVisiteur, "Le service des comptes est indisponible pour le moment. Réessaie plus tard.", "erreur");
    return;
  }

  const URL_COMPTE = location.origin + location.pathname;
  const RESERVES = ["admin", "administrateur", "moderateur", "modérateur", "vaelmyr", "vaelos", "systeme", "système",
    "support", "staff", "octave", "marchand", "serveur"];
  const SEUILS_VIP = [0, 750, 2000, 4000, 7000, 11000, 16000, 23000, 32000, 45000, 62000, 85000];
  const EMPLACEMENTS = [["weapon", "Arme"], ["offhand", "Main gauche"], ["head", "Tête"], ["armor", "Torse"], ["feet", "Pieds"], ["mount", "Monture"]];
  const MAX_EMPLACEMENTS = 2;

  let utilisateur = null;   // utilisateur Supabase (id, email)
  let profil = null;        // public.profiles
  let persos = [];          // public.characters
  let banque = null;        // public.banks
  let catalogue = new Map();
  let persoChoisi = null;
  let messageApresDeconnexion = "";

  // ================================================================== outils
  const emailValide = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) && e.length <= 254;

  /** Raison du refus d'un pseudo ou d'un nom (mêmes règles que la base), "" si valide. */
  function raisonNom(p) {
    if (!p || p.length < 3) return "3 caractères minimum.";
    if (p.length > 16) return "16 caractères maximum.";
    if (p !== p.trim()) return "Pas d'espace au début ni à la fin.";
    if (/\s\s/.test(p)) return "Pas de double espace.";
    if (!/^[A-Za-zÀ-ÖØ-öø-ÿ0-9 _'-]+$/.test(p)) return "Lettres, chiffres, espace, tiret, apostrophe et _ uniquement.";
    if (RESERVES.indexOf(p.toLowerCase()) >= 0) return "Ce nom est réservé.";
    return "";
  }

  function forceMotDePasse(m) {
    let s = 0;
    if (m.length >= 10) s++;
    if (m.length >= 14) s++;
    if (/[a-z]/.test(m) && /[A-Z]/.test(m)) s++;
    if (/\d/.test(m)) s++;
    if (/[^A-Za-z0-9]/.test(m)) s++;
    if (m.length < 10) s = Math.min(s, 1);
    return s; // 0 à 5
  }

  function bouton(form) { return form.querySelector('[type="submit"]'); }

  function heros(cle) { return V.HEROS[cle] || { nom: "Aventurier", role: "" }; }

  function portrait(cle) {
    const ok = Object.prototype.hasOwnProperty.call(V.HEROS, cle);
    return V.el("div", { class: "perso-portrait" },
      ok ? V.el("img", { src: "assets/img/heros/" + cle + "-tete.webp", alt: "", width: 160, height: 160, loading: "lazy" }) : null);
  }

  function enJeu(c) { return c.online_until && new Date(c.online_until).getTime() > Date.now(); }

  function pastillesStatut(c) {
    return [
      V.el("span", { class: "pastille " + (c.verified ? "pastille-teal" : "pastille-gris"),
        title: c.verified ? "Géré par les serveurs du jeu" : "Copie d'une sauvegarde locale : affichage seulement",
        texte: c.verified ? "Vérifié" : "Copie importée" }),
      enJeu(c) ? V.el("span", { class: "pastille pastille-teal", texte: "En jeu" }) : null
    ];
  }

  function totalObjets(lignes) {
    const total = lignes.reduce((s, l) => s + Number(l.qty || 0), 0);
    if (!lignes.length) return "";
    return V.nombre(lignes.length) + (lignes.length > 1 ? " objets différents" : " objet") + " · " + V.nombre(total) + " au total";
  }

  function grilleObjets(zone, lignes, texteVide) {
    V.vider(zone);
    if (!lignes.length) { zone.append(V.el("p", { class: "vide-texte", texte: texteVide })); return; }
    V.trierObjets(lignes, catalogue).forEach((l) => zone.append(V.vignette(l.item, l.item_id, Number(l.qty))));
  }

  // ================================================================== visiteur : connexion, inscription
  const formulaires = {
    connexion: $("#form-connexion"), inscription: $("#form-inscription"),
    oubli: $("#form-oubli"), nouveau: $("#form-nouveau-mdp")
  };
  const ongletsVisiteur = $(".onglets", vues.visiteur);

  function formulaireVisiteur(nom, garderMessage) {
    Object.keys(formulaires).forEach((k) => { formulaires[k].hidden = k !== nom; });
    ongletsVisiteur.hidden = !(nom === "connexion" || nom === "inscription");
    ["connexion", "inscription"].forEach((k) => {
      const b = $("#onglet-" + k);
      b.setAttribute("aria-selected", String(k === nom));
      b.tabIndex = k === nom ? 0 : -1;
    });
    if (!garderMessage) V.message(msgVisiteur, "");
  }
  $("#onglet-connexion").addEventListener("click", () => formulaireVisiteur("connexion"));
  $("#onglet-inscription").addEventListener("click", () => formulaireVisiteur("inscription"));
  ongletsVisiteur.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const vers = formulaires.connexion.hidden ? "connexion" : "inscription";
    formulaireVisiteur(vers);
    $("#onglet-" + vers).focus();
  });
  $("#lien-oubli").addEventListener("click", (e) => {
    e.preventDefault();
    formulaireVisiteur("oubli");
    $("#ou-email").value = $("#cx-email").value.trim();
    $("#ou-email").focus();
  });
  $("#lien-retour").addEventListener("click", (e) => { e.preventDefault(); formulaireVisiteur("connexion"); });

  formulaires.connexion.addEventListener("submit", (e) => {
    e.preventDefault();
    const email = $("#cx-email").value.trim();
    const mdp = $("#cx-mdp").value;
    if (!emailValide(email) || !mdp) {
      V.message(msgVisiteur, "Indique ton adresse e-mail et ton mot de passe.", "erreur");
      return;
    }
    V.occupe(bouton(formulaires.connexion), async () => {
      V.message(msgVisiteur, "");
      const r = await db.auth.signInWithPassword({ email: email, password: mdp });
      if (r.error) V.message(msgVisiteur, V.messageErreur(r.error), "erreur");
      else $("#cx-mdp").value = "";
    });
  });

  // Pseudo : règles locales puis disponibilité (avec un petit délai)
  let minuteurPseudo = null;
  $("#ins-pseudo").addEventListener("input", () => {
    clearTimeout(minuteurPseudo);
    const p = $("#ins-pseudo").value;
    const indice = $("#ins-pseudo-indice");
    indice.className = "indice-pseudo";
    if (!p) { indice.textContent = ""; return; }
    const raison = raisonNom(p);
    if (raison) { indice.textContent = raison; indice.className = "indice-pseudo ko"; return; }
    indice.textContent = "Vérification…";
    minuteurPseudo = setTimeout(async () => {
      const r = await db.rpc("pseudo_disponible", { p_pseudo: p });
      if ($("#ins-pseudo").value !== p) return;
      if (r.error) { indice.textContent = ""; return; }
      indice.textContent = r.data ? "Pseudo disponible." : "Ce pseudo est déjà pris.";
      indice.className = "indice-pseudo " + (r.data ? "ok" : "ko");
    }, 450);
  });

  function majForce(champ, barre) {
    const s = forceMotDePasse(champ.value);
    barre.style.width = (s * 20) + "%";
    barre.className = s >= 4 ? "fort" : s >= 2 ? "moyen" : "";
  }
  $("#ins-mdp").addEventListener("input", () => majForce($("#ins-mdp"), $("#ins-force")));

  function erreurMotDePasse(mdp, mdp2) {
    if (mdp.length < 10) return "Mot de passe : 10 caractères minimum.";
    if (forceMotDePasse(mdp) < 2) return "Mot de passe trop simple : ajoute des chiffres, des majuscules ou des symboles.";
    if (mdp !== mdp2) return "Les deux mots de passe ne correspondent pas.";
    return "";
  }

  formulaires.inscription.addEventListener("submit", (e) => {
    e.preventDefault();
    const pseudo = $("#ins-pseudo").value;
    const email = $("#ins-email").value.trim();
    const mdp = $("#ins-mdp").value;
    let erreur = raisonNom(pseudo) ? "Pseudo : " + raisonNom(pseudo) : "";
    if (!erreur && !emailValide(email)) erreur = "Adresse e-mail invalide.";
    if (!erreur) erreur = erreurMotDePasse(mdp, $("#ins-mdp2").value);
    if (!erreur && !$("#ins-cgu").checked) erreur = "Accepte les conditions d'utilisation pour continuer.";
    if (erreur) { V.message(msgVisiteur, erreur, "erreur"); return; }
    V.occupe(bouton(formulaires.inscription), async () => {
      V.message(msgVisiteur, "");
      const r = await db.auth.signUp({
        email: email, password: mdp,
        options: { data: { pseudo: pseudo }, emailRedirectTo: URL_COMPTE }
      });
      if (r.error) { V.message(msgVisiteur, V.messageErreur(r.error), "erreur"); return; }
      if (r.data && r.data.session) return; // confirmation par e-mail désactivée : connecté tout de suite
      formulaires.inscription.reset();
      $("#ins-pseudo-indice").textContent = "";
      majForce($("#ins-mdp"), $("#ins-force"));
      formulaireVisiteur("connexion");
      V.message(msgVisiteur, "Presque fini ! Ouvre le lien de confirmation envoyé à " + email +
        " (regarde aussi dans les courriers indésirables). Si tu avais déjà un compte avec cette adresse, connecte-toi simplement.", "ok");
    });
  });

  formulaires.oubli.addEventListener("submit", (e) => {
    e.preventDefault();
    const email = $("#ou-email").value.trim();
    if (!emailValide(email)) { V.message(msgVisiteur, "Adresse e-mail invalide.", "erreur"); return; }
    V.occupe(bouton(formulaires.oubli), async () => {
      const r = await db.auth.resetPasswordForEmail(email, { redirectTo: URL_COMPTE });
      if (r.error && (r.error.status === 429 || r.error.code === "over_email_send_rate_limit")) {
        V.message(msgVisiteur, V.messageErreur(r.error), "erreur");
        return;
      }
      // Même réponse que l'adresse existe ou non (on ne révèle pas qui est inscrit)
      V.message(msgVisiteur, "Si un compte existe avec cette adresse, un e-mail vient de partir. Ouvre le lien qu'il contient pour choisir un nouveau mot de passe.", "ok");
    });
  });

  formulaires.nouveau.addEventListener("submit", (e) => {
    e.preventDefault();
    const mdp = $("#nm-mdp").value;
    const erreur = erreurMotDePasse(mdp, $("#nm-mdp2").value);
    if (erreur) { V.message(msgVisiteur, erreur, "erreur"); return; }
    V.occupe(bouton(formulaires.nouveau), async () => {
      const r = await db.auth.updateUser({ password: mdp });
      if (r.error) { V.message(msgVisiteur, V.messageErreur(r.error), "erreur"); return; }
      formulaires.nouveau.reset();
      recuperation = false;
      V.toast("Nouveau mot de passe enregistré.", "ok");
      const s = await V.session();
      if (s) { utilisateur = s.user; chargerMembre(); }
      else formulaireVisiteur("connexion");
    });
  });

  // ================================================================== session
  db.auth.onAuthStateChange((evenement, session) => {
    // Pas d'appel Supabase directement dans ce rappel (recommandation de supabase-js)
    setTimeout(() => surSession(evenement, session), 0);
  });

  function surSession(evenement, session) {
    if (evenement === "PASSWORD_RECOVERY") recuperation = true;
    if (session) lienRecu = null;
    if (!session && lienRecu) { reessayerLien(); return; }
    if (!session) {
      utilisateur = null; profil = null; persos = []; banque = null; persoChoisi = null;
      recuperation = false;
      V.majBoutonCompte(null);
      montrer("visiteur");
      if (!formulaires.nouveau.hidden) formulaireVisiteur("connexion");
      if (messageApresDeconnexion) { V.message(msgVisiteur, messageApresDeconnexion, "ok"); messageApresDeconnexion = ""; }
      return;
    }
    if (recuperation) {
      utilisateur = session.user;
      montrer("visiteur");
      formulaireVisiteur("nouveau", true);
      V.message(msgVisiteur, "Choisis ton nouveau mot de passe.", "info");
      return;
    }
    const memeCompte = utilisateur && utilisateur.id === session.user.id;
    utilisateur = session.user;
    majEmailActuel();
    if (!memeCompte) chargerMembre();
  }

  /** Le lien reçu par e-mail n'a pas pu être vérifié du premier coup : second essai, puis message clair. */
  async function reessayerLien() {
    const jetons = lienRecu;
    lienRecu = null;
    let erreur = null;
    try {
      const r = await db.auth.setSession(jetons);
      erreur = r.error;
    } catch (e) { erreur = e; }
    history.replaceState(null, "", location.pathname); // les jetons ne restent pas dans l'adresse
    if (!erreur) return; // la session ouverte repasse par surSession
    recuperation = false;
    V.majBoutonCompte(null);
    montrer("visiteur");
    formulaireVisiteur("oubli");
    V.message(msgVisiteur, "Ton lien n'a pas pu être vérifié. Vérifie ta connexion, puis demande un nouveau lien ici.", "erreur");
  }

  // Lien d'e-mail expiré ou invalide
  if (codeErreurLien) {
    montrer("visiteur");
    V.message(msgVisiteur, V.ERREURS[codeErreurLien] || "Ce lien n'est plus valide. Demande-en un nouveau.", "erreur");
    setTimeout(() => history.replaceState(null, "", location.pathname), 0);
  }

  // ================================================================== membre
  const onglets = V.onglets($(".onglets", vues.membre), (id) => {
    const nom = id.replace(/^o-/, "");
    if (history.replaceState) history.replaceState(null, "", "#" + nom);
  });
  vues.membre.addEventListener("click", (e) => {
    const lien = e.target.closest("[data-aller]");
    if (!lien) return;
    e.preventDefault();
    onglets.activer("o-" + lien.dataset.aller);
  });

  async function chargerMembre() {
    const uid = utilisateur.id;
    if (vues.membre.hidden) montrer("chargement");
    try {
      const [p, c, b, cat] = await Promise.all([
        db.from("profiles").select("id,pseudo,created_at,banned_until").eq("id", uid).maybeSingle(),
        db.from("characters").select("id,slot,name,hero,level,xp,silver,gold,power,title,skin,guild,equipment,data,vip_level,premium_until,verified,online_until,created_at,updated_at")
          .eq("account_id", uid).order("slot"),
        db.from("banks").select("chests,ah_earnings,verified,updated_at").eq("account_id", uid).maybeSingle(),
        V.catalogue().catch(() => new Map())
      ]);
      if (!utilisateur || utilisateur.id !== uid || recuperation) return;
      if (p.error) throw p.error;
      if (c.error) throw c.error;
      if (b.error) throw b.error;
      if (!p.data) {
        const err = new Error("compte_introuvable"); err.code = "compte_introuvable"; throw err;
      }
      profil = p.data; persos = c.data || []; banque = b.data || { chests: 1, ah_earnings: 0, verified: false };
      catalogue = cat;
      afficherEntete();
      afficherPersos();
      afficherBanque();
      montrer("membre");
      const voulu = location.hash.replace(/^#/, "");
      if (["personnages", "banque", "importer", "parametres"].indexOf(voulu) >= 0) onglets.activer("o-" + voulu);
    } catch (err) {
      montrer("membre");
      V.toast("Impossible de charger ton compte : " + V.messageErreur(err), "erreur", 9000);
    }
  }

  async function recharger() {
    if (!utilisateur) return;
    const uid = utilisateur.id;
    const [c, b] = await Promise.all([
      db.from("characters").select("id,slot,name,hero,level,xp,silver,gold,power,title,skin,guild,equipment,data,vip_level,premium_until,verified,online_until,created_at,updated_at")
        .eq("account_id", uid).order("slot"),
      db.from("banks").select("chests,ah_earnings,verified,updated_at").eq("account_id", uid).maybeSingle()
    ]);
    if (!c.error) persos = c.data || [];
    if (!b.error && b.data) banque = b.data;
    afficherPersos();
    afficherBanque();
  }

  function afficherEntete() {
    $("#m-pseudo").textContent = profil.pseudo;
    V.majBoutonCompte(profil.pseudo);
    let texte = "Membre depuis le " + V.date(profil.created_at);
    if (profil.banned_until && new Date(profil.banned_until).getTime() > Date.now()) {
      texte += " · Compte suspendu jusqu'au " + V.dateHeure(profil.banned_until);
    }
    $("#m-depuis").textContent = texte;
    $("#pa-pseudo").placeholder = profil.pseudo;
    majEmailActuel();
  }

  function majEmailActuel() {
    if (!utilisateur) return;
    let t = "Adresse actuelle : " + (utilisateur.email || "inconnue");
    if (utilisateur.new_email) t += " (changement en attente vers " + utilisateur.new_email + ")";
    $("#pa-email-actuel").textContent = t;
  }

  $("#b-deconnexion").addEventListener("click", (e) => {
    V.occupe(e.currentTarget, async () => { await db.auth.signOut({ scope: "local" }); });
  });

  // ------------------------------------------------------------------ personnages
  function afficherPersos() {
    const liste = V.vider($("#liste-persos"));
    $("#aucun-perso").hidden = persos.length > 0;
    if (!persos.some((c) => c.id === persoChoisi)) persoChoisi = persos.length ? persos[0].id : null;
    persos.forEach((c) => {
      liste.append(V.el("button", {
        type: "button", class: "carte perso", "aria-pressed": String(c.id === persoChoisi),
        dataset: { id: c.id }, onclick: () => choisirPerso(c.id)
      },
        portrait(c.hero),
        V.el("div", null,
          V.el("h3", { texte: c.name }),
          V.el("div", { class: "meta" },
            V.el("span", { texte: heros(c.hero).nom }),
            V.el("span", { texte: "Niveau " + c.level }),
            V.argent(c.silver)),
          V.el("div", { class: "meta" }, pastillesStatut(c)))));
    });
    remplirSelectPersos($("#b-perso"));
    if (persoChoisi) choisirPerso(persoChoisi);
    else $("#detail-perso").hidden = true;
  }

  function remplirSelectPersos(select) {
    const avant = select.value;
    V.vider(select);
    const tries = persos.slice().sort((a, b) => Number(b.verified) - Number(a.verified) || a.slot - b.slot);
    tries.forEach((c) => {
      select.append(V.el("option", { value: c.id,
        texte: c.name + " · niveau " + c.level + (c.verified ? "" : " (non vérifié)") }));
    });
    if (!tries.length) select.append(V.el("option", { value: "", texte: "Aucun personnage" }));
    if (tries.some((c) => c.id === avant)) select.value = avant;
  }

  async function choisirPerso(id) {
    const c = persos.find((x) => x.id === id);
    if (!c) return;
    persoChoisi = id;
    V.$$("#liste-persos .perso").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.id === id)));
    $("#detail-perso").hidden = false;
    $("#d-nom").textContent = c.name;
    V.vider($("#d-statut")).append(...pastillesStatut(c).filter(Boolean));

    const infos = V.vider($("#d-infos"));
    const morceaux = [
      heros(c.hero).nom + (heros(c.hero).role ? " (" + heros(c.hero).role + ")" : ""),
      "Niveau " + c.level,
      V.argent(c.silver),
      Number(c.gold) > 0 ? V.or(c.gold) : null,
      c.guild ? "Guilde : " + c.guild : null,
      c.title ? "Titre : " + c.title : null,
      c.vip_level > 0 ? "VIP " + c.vip_level + (c.premium_until && new Date(c.premium_until).getTime() > Date.now()
        ? " (actif jusqu'au " + V.date(c.premium_until) + ")" : "") : null,
      c.data && c.data.ile ? "Île : niveau " + V.nombre(c.data.ile) : null,
      c.verified ? "Mis à jour le " + V.dateHeure(c.updated_at)
        : (c.data && c.data.importe_le ? "Importé le " + V.dateHeure(c.data.importe_le) : null)
    ].filter(Boolean);
    morceaux.forEach((m, i) => { if (i) infos.append(" · "); infos.append(m); });

    const equip = V.vider($("#d-equipement"));
    EMPLACEMENTS.forEach(([cle, libelle]) => {
      const idObjet = c.equipment && typeof c.equipment[cle] === "string" ? c.equipment[cle] : "";
      equip.append(V.el("div", { class: "emplacement" },
        idObjet ? V.vignette(catalogue.get(idObjet), idObjet, 1) : V.el("div", { class: "objet vide", "aria-hidden": "true" }),
        V.el("span", { texte: libelle })));
    });

    $("#b-retirer-perso").hidden = c.verified;
    const sac = $("#d-sac");
    V.vider(sac).append(V.el("p", { class: "meta" }, V.el("span", { class: "chargement" }), " Chargement du sac…"));
    $("#d-sac-total").textContent = "";
    const r = await db.from("character_items").select("item_id,qty").eq("character_id", c.id).limit(1000);
    if (persoChoisi !== c.id) return;
    if (r.error) { V.vider(sac).append(V.el("p", { class: "vide-texte", texte: V.messageErreur(r.error) })); return; }
    grilleObjets(sac, r.data || [], "Le sac est vide.");
    $("#d-sac-total").textContent = totalObjets(r.data || []);
  }

  $("#b-retirer-perso").addEventListener("click", (e) => {
    const b = e.currentTarget;
    if (!persoChoisi || !V.deuxiemeClic(b, "Clique encore pour confirmer")) return;
    V.occupe(b, async () => {
      try {
        await V.rpc("retirer_personnage_importe", { p_character: persoChoisi });
        V.toast("Personnage retiré du site. Ta sauvegarde sur ton PC n'est pas touchée.", "ok");
        persoChoisi = null;
        await recharger();
      } catch (err) { V.toast(V.messageErreur(err), "erreur"); }
    });
  });

  // ------------------------------------------------------------------ banque
  async function afficherBanque() {
    V.vider($("#b-gains")).append(V.argent(banque.ah_earnings));
    $("#b-encaisser").disabled = !(Number(banque.ah_earnings) > 0) || !persos.length;
    $("#b-infos").textContent = V.nombre(banque.chests) + (banque.chests > 1 ? " coffres" : " coffre") + " · partagée par tous tes personnages";
    V.vider($("#b-statut")).append(V.el("span", {
      class: "pastille " + (banque.verified ? "pastille-teal" : "pastille-gris"),
      texte: banque.verified ? "Vérifiée par le serveur" : "Copie importée ou vide"
    }));
    const zone = $("#b-objets");
    const r = await db.from("bank_items").select("item_id,qty").eq("account_id", utilisateur.id).limit(1000);
    if (r.error) { V.vider(zone).append(V.el("p", { class: "vide-texte", texte: V.messageErreur(r.error) })); return; }
    grilleObjets(zone, r.data || [], "Ta banque est vide.");
    $("#b-total").textContent = totalObjets(r.data || []);
  }

  let requeteEncaisser = V.uuid();
  $("#b-encaisser").addEventListener("click", (e) => {
    const perso = $("#b-perso").value;
    if (!perso) return;
    V.occupe(e.currentTarget, async () => {
      try {
        const r = await V.rpc("hdv_encaisser", { p_character: perso, p_request: requeteEncaisser });
        requeteEncaisser = V.uuid();
        V.toast(V.nombre(r.montant) + " pièces d'argent encaissées.", "ok");
        await recharger();
      } catch (err) {
        if (err.code) requeteEncaisser = V.uuid(); // réponse du serveur : nouvelle requête au prochain essai
        V.toast(V.messageErreur(err), "erreur");
      }
    });
  });

  // ------------------------------------------------------------------ import de sauvegarde
  const zoneDepot = $("#zone-depot");
  const champFichiers = $("#fichiers-sauvegarde");
  const msgImport = $("#msg-import");
  let aImporter = null;

  zoneDepot.addEventListener("dragover", (e) => { e.preventDefault(); zoneDepot.classList.add("survol"); });
  zoneDepot.addEventListener("dragleave", () => zoneDepot.classList.remove("survol"));
  zoneDepot.addEventListener("drop", (e) => {
    e.preventDefault();
    zoneDepot.classList.remove("survol");
    lireFichiers(e.dataTransfer ? e.dataTransfer.files : []);
  });
  champFichiers.addEventListener("change", () => { lireFichiers(champFichiers.files); champFichiers.value = ""; });

  function entier(v, min, max) {
    const n = Math.floor(Number(v));
    if (!Number.isFinite(n)) return null;
    return Math.min(Math.max(n, min), max);
  }
  function texteCourt(v, n) { return typeof v === "string" && v.trim() ? v.trim().slice(0, n) : ""; }
  function objetsPropres(dict, max) {
    const out = {};
    if (!dict || typeof dict !== "object" || Array.isArray(dict)) return out;
    let n = 0;
    Object.keys(dict).forEach((k) => {
      if (n >= max || !/^[a-z0-9_]{1,64}$/.test(k)) return;
      const q = entier(dict[k], 0, 1000000000);
      if (q > 0) { out[k] = q; n++; }
    });
    return out;
  }
  function equipementPropre(e) {
    const out = {};
    if (!e || typeof e !== "object" || Array.isArray(e)) return out;
    Object.keys(e).forEach((k) => {
      if (/^[a-z_]{1,16}$/.test(k) && typeof e[k] === "string" && /^[a-z0-9_]{1,64}$/.test(e[k])) out[k] = e[k];
    });
    return out;
  }
  function niveauVip(points, premiumUnix) {
    const p = Math.max(0, Number(points) || 0);
    const actif = premiumUnix > 0 && premiumUnix * 1000 > Date.now();
    if (!actif && p <= 0) return 0;
    let n = 0;
    SEUILS_VIP.forEach((s, i) => { if (p >= s) n = i + 1; });
    return n;
  }
  function donneesPerso(s) {
    const premium = entier(s.premium_until, 0, 32503680000) || 0;
    const data = {};
    const garder = (cle, v) => {
      if (v === undefined || v === null || v === "") return;
      const t = JSON.stringify(v);
      if (t && t.length <= 6000) data[cle] = v;
    };
    garder("metiers", s.professions);
    garder("montures", s.mounts);
    garder("tour", s.tower_tiers);
    garder("ile", s.island_level);
    garder("cree_le", s.created);
    const guilde = s.guild && typeof s.guild === "object" ? s.guild.name : s.guild;
    return {
      nom: typeof s.name === "string" ? s.name : "",
      heros: typeof s.hero === "string" ? s.hero : "",
      niveau: entier(s.level, 1, 100) || 1,
      xp: entier(s.xp, 0, 999999999999999) || 0,
      argent: entier(s.silver, 0, 999999999999999) || 0,
      or: entier(s.gold, 0, 999999999999999) || 0,
      titre: texteCourt(s.active_title, 40),
      apparence: texteCourt(s.active_skin, 40),
      guilde: texteCourt(guilde, 32),
      vip_niveau: niveauVip(s.vip_points, premium),
      premium_jusqua: premium || null,
      equipement: equipementPropre(s.equipment),
      objets: objetsPropres(s.inventory, 500),
      data: data
    };
  }

  async function lireFichiers(fichiers) {
    V.message(msgImport, "");
    const liste = Array.from(fichiers || []).slice(0, 4);
    if (!liste.length) return;
    let fichierPersos = null, fichierBanque = null;
    const ignores = [];
    for (const f of liste) {
      if (f.size > 4 * 1024 * 1024) { ignores.push(f.name); continue; }
      let json = null;
      try { json = JSON.parse(await f.text()); } catch (e) { json = null; }
      if (json && typeof json === "object" && Array.isArray(json.slots)) fichierPersos = json;
      else if (json && typeof json === "object" && json.items && typeof json.items === "object" && !Array.isArray(json.items)) fichierBanque = json;
      else ignores.push(f.name);
    }
    if (!fichierPersos && !fichierBanque) {
      $("#apercu-import").hidden = true;
      aImporter = null;
      V.message(msgImport, "Ces fichiers ne ressemblent pas à une sauvegarde de Vaelmyr Online. Choisis vaelmyr_personnages.json (et vaelmyr_personnages_banque.json pour la banque).", "erreur");
      return;
    }

    const lot = { persos: [], banque: null, ignores: ignores };
    if (fichierPersos) {
      fichierPersos.slots.slice(0, MAX_EMPLACEMENTS).forEach((s, i) => {
        if (!s || typeof s !== "object") return;
        const d = donneesPerso(s);
        let erreur = "";
        if (raisonNom(d.nom)) erreur = "nom_invalide";
        else if (!Object.prototype.hasOwnProperty.call(V.HEROS, d.heros)) erreur = "heros_invalide";
        else if (persos.some((c) => c.slot === i && c.verified)) erreur = "personnage_verifie";
        lot.persos.push({ slot: i, donnees: d, erreur: erreur });
      });
    }
    if (fichierBanque) {
      lot.banque = { objets: objetsPropres(fichierBanque.items, 1000), coffres: entier(fichierBanque.chests, 1, 50) || 1, ancienne: false };
    } else if (fichierPersos) {
      // Anciennes sauvegardes : une banque par personnage, fusionnée comme le fait le jeu
      const fusion = {};
      let coffres = 1;
      fichierPersos.slots.forEach((s) => {
        if (!s || typeof s !== "object") return;
        const o = objetsPropres(s.bank, 1000);
        Object.keys(o).forEach((k) => { fusion[k] = Math.min((fusion[k] || 0) + o[k], 1000000000); });
        coffres = Math.max(coffres, entier(s.bank_chests, 1, 50) || 1);
      });
      if (Object.keys(fusion).length) lot.banque = { objets: fusion, coffres: coffres, ancienne: true };
    }
    if (lot.banque && banque && banque.verified) lot.banque.erreur = "banque_verifiee";
    aImporter = lot;
    afficherApercu(lot);
  }

  function afficherApercu(lot) {
    const zone = V.vider($("#apercu-persos"));
    lot.persos.forEach((p) => {
      const d = p.donnees;
      const nbObjets = Object.keys(d.objets).length;
      zone.append(V.el("div", { class: "carte perso perso-statique" },
        portrait(d.heros),
        V.el("div", null,
          V.el("h3", { texte: d.nom || "Sans nom" }),
          V.el("div", { class: "meta" },
            V.el("span", { texte: heros(d.heros).nom }),
            V.el("span", { texte: "Niveau " + d.niveau }),
            V.argent(d.argent),
            V.el("span", { texte: V.nombre(nbObjets) + (nbObjets > 1 ? " objets" : " objet") + " dans le sac" })),
          p.erreur ? V.el("div", { class: "meta" }, V.el("span", { class: "pastille pastille-rouge", texte: V.messageErreur(p.erreur) })) : null)));
    });
    if (!lot.persos.length) zone.append(V.el("p", { class: "vide-texte", texte: "Aucun personnage dans ces fichiers." }));

    let texteBanque;
    if (lot.banque) {
      const n = Object.keys(lot.banque.objets).length;
      texteBanque = "Banque commune : " + V.nombre(n) + (n > 1 ? " objets différents" : " objet") + ", " +
        V.nombre(lot.banque.coffres) + (lot.banque.coffres > 1 ? " coffres" : " coffre") +
        (lot.banque.ancienne ? " (ancienne banque des personnages)." : ".") +
        (lot.banque.erreur ? " " + V.messageErreur(lot.banque.erreur) : "");
    } else {
      texteBanque = "Pas de fichier de banque : seuls les personnages seront importés.";
    }
    if (lot.ignores.length) texteBanque += " Fichiers ignorés : " + lot.ignores.join(", ") + ".";
    $("#apercu-banque").textContent = texteBanque;
    $("#apercu-import").hidden = false;
    const importable = lot.persos.some((p) => !p.erreur) || (lot.banque && !lot.banque.erreur);
    $("#b-importer").disabled = !importable;
  }

  $("#b-importer").addEventListener("click", (e) => {
    if (!aImporter) return;
    const lot = aImporter;
    V.occupe(e.currentTarget, async () => {
      const erreurs = [];
      let nbPersos = 0, banqueOk = false;
      for (const p of lot.persos) {
        if (p.erreur) { erreurs.push((p.donnees.nom || "Personnage") + " : " + V.messageErreur(p.erreur)); continue; }
        try {
          await V.rpc("importer_personnage", { p_slot: p.slot, p_donnees: p.donnees, p_request: V.uuid() });
          nbPersos++;
        } catch (err) { erreurs.push((p.donnees.nom || "Personnage") + " : " + V.messageErreur(err)); }
      }
      if (lot.banque && !lot.banque.erreur) {
        try {
          await V.rpc("importer_banque", { p_objets: lot.banque.objets, p_coffres: lot.banque.coffres, p_request: V.uuid() });
          banqueOk = true;
        } catch (err) { erreurs.push("Banque : " + V.messageErreur(err)); }
      } else if (lot.banque && lot.banque.erreur) {
        erreurs.push("Banque : " + V.messageErreur(lot.banque.erreur));
      }
      const reussi = [];
      if (nbPersos) reussi.push(nbPersos + (nbPersos > 1 ? " personnages importés" : " personnage importé"));
      if (banqueOk) reussi.push("banque importée");
      let texte = reussi.length ? reussi.join(" et ").replace(/^./, (x) => x.toUpperCase()) + "." : "";
      if (erreurs.length) texte += (texte ? " " : "") + "Problèmes : " + erreurs.join(" ; ");
      V.message(msgImport, texte, erreurs.length ? (reussi.length ? "info" : "erreur") : "ok");
      if (reussi.length) {
        $("#apercu-import").hidden = true;
        aImporter = null;
        await recharger();
        if (!erreurs.length) {
          V.toast("Import terminé.", "ok");
          onglets.activer("o-personnages");
        }
      }
    });
  });

  // ------------------------------------------------------------------ paramètres
  const msgParametres = $("#msg-parametres");

  $("#f-pseudo").addEventListener("submit", (e) => {
    e.preventDefault();
    const pseudo = $("#pa-pseudo").value;
    const raison = raisonNom(pseudo);
    if (raison) { V.message(msgParametres, "Pseudo : " + raison, "erreur"); return; }
    V.occupe(bouton(e.currentTarget), async () => {
      try {
        const r = await V.rpc("changer_pseudo", { p_pseudo: pseudo });
        profil.pseudo = r.pseudo;
        afficherEntete();
        $("#pa-pseudo").value = "";
        V.message(msgParametres, "Ton pseudo est maintenant « " + r.pseudo + " ».", "ok");
      } catch (err) { V.message(msgParametres, V.messageErreur(err), "erreur"); }
    });
  });

  $("#f-email").addEventListener("submit", (e) => {
    e.preventDefault();
    const email = $("#pa-email").value.trim();
    if (!emailValide(email)) { V.message(msgParametres, "Adresse e-mail invalide.", "erreur"); return; }
    V.occupe(bouton(e.currentTarget), async () => {
      const r = await db.auth.updateUser({ email: email }, { emailRedirectTo: URL_COMPTE });
      if (r.error) { V.message(msgParametres, V.messageErreur(r.error), "erreur"); return; }
      $("#pa-email").value = "";
      if (r.data && r.data.user) { utilisateur = r.data.user; majEmailActuel(); }
      V.message(msgParametres, "Confirme le changement avec le lien envoyé à " + email + ". Selon les réglages, un lien part aussi vers ton ancienne adresse.", "ok");
    });
  });

  $("#f-mdp").addEventListener("submit", (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const mdp = $("#pa-mdp").value;
    const erreur = erreurMotDePasse(mdp, $("#pa-mdp2").value);
    if (erreur) { V.message(msgParametres, erreur, "erreur"); return; }
    V.occupe(bouton(form), async () => {
      const r = await db.auth.updateUser({ password: mdp });
      if (r.error) { V.message(msgParametres, V.messageErreur(r.error), "erreur"); return; }
      form.reset();
      V.message(msgParametres, "Mot de passe changé.", "ok");
    });
  });

  $("#f-supprimer").addEventListener("submit", (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const confirmation = $("#pa-confirmation").value;
    if (!profil || confirmation !== profil.pseudo) {
      V.message(msgParametres, "Pour confirmer, tape exactement ton pseudo : " + (profil ? profil.pseudo : "") + ".", "erreur");
      return;
    }
    const b = bouton(form);
    if (!V.deuxiemeClic(b, "Clique encore : suppression définitive")) return;
    V.occupe(b, async () => {
      try {
        await V.rpc("supprimer_mon_compte", { p_confirmation: confirmation });
        messageApresDeconnexion = "Ton compte et toutes ses données ont été supprimés.";
        await db.auth.signOut({ scope: "local" }).catch(() => null);
      } catch (err) { V.message(msgParametres, V.messageErreur(err), "erreur"); }
    });
  });
})();
