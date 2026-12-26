/* =====================================================================
   Vaelmyr Online : « Mon compte »
   Inscription, connexion, personnages, banque, paramètres.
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
  const EMPLACEMENTS = [["weapon", "Arme"], ["offhand", "Main gauche"], ["head", "Tête"], ["armor", "Torse"], ["feet", "Pieds"], ["mount", "Monture"]];
  const CASES_PAR_COFFRE = 40;

  let utilisateur = null;   // utilisateur Supabase (id, email)
  let profil = null;        // public.profiles
  let persos = [];          // public.characters
  let banque = null;        // public.banks
  let catalogue = new Map();
  let persoChoisi = null;
  let suivi = null;         // mon_profil() : heures de jeu et rangement ; null tant que la base ne le connaît pas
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
    return [enJeu(c) ? V.el("span", { class: "pastille pastille-teal", texte: "En jeu" }) : null];
  }

  function totalObjets(lignes) {
    const total = lignes.reduce((s, l) => s + Number(l.qty || 0), 0);
    if (!lignes.length) return "";
    return V.nombre(lignes.length) + (lignes.length > 1 ? " objets différents" : " objet") + " · " + V.nombre(total) + " au total";
  }

  function caseObjet(item, id, qte, lieu) {
    return V.el("button", { type: "button", class: "choix-objet", "aria-label": (item ? item.name : id) + (qte > 1 ? ", " + V.nombre(qte) : ""),
      onclick: () => V.fiche(item, id, qte, lieu) }, V.vignette(item, id, qte));
  }

  function grilleObjets(zone, lignes, texteVide, lieu) {
    V.vider(zone);
    if (!lignes.length) { zone.append(V.el("p", { class: "vide-texte", texte: texteVide })); return; }
    V.trierObjets(lignes, catalogue).forEach((l) => zone.append(caseObjet(l.item, l.item_id, Number(l.qty), lieu)));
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

  const msgOubli = $("#msg-oubli");
  formulaires.oubli.addEventListener("submit", (e) => {
    e.preventDefault();
    const email = $("#ou-email").value.trim();
    V.message(msgOubli, "");
    if (!emailValide(email)) { V.message(msgOubli, "Adresse e-mail invalide.", "erreur"); return; }
    V.occupe(bouton(formulaires.oubli), async () => {
      const r = await db.auth.resetPasswordForEmail(email, { redirectTo: URL_COMPTE });
      if (r.error) { V.message(msgOubli, V.messageErreur(r.error), "erreur"); msgOubli.focus(); return; }
      // Même réponse que l'adresse existe ou non (on ne révèle pas qui est inscrit)
      V.message(msgOubli, "Si un compte existe avec l'adresse « " + email + " », un mail vient de partir. Vérifie bien l'adresse tapée, et regarde aussi dans tes courriers indésirables.", "ok");
      msgOubli.focus();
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
        db.from("banks").select("chests,ah_earnings,or_gains,verified,updated_at").eq("account_id", uid).maybeSingle(),
        V.catalogue().catch(() => new Map()),
        V.rpc("mon_profil").then((s) => { suivi = s; }).catch(() => { suivi = null; })
      ]);
      if (!utilisateur || utilisateur.id !== uid || recuperation) return;
      if (p.error) throw p.error;
      if (c.error) throw c.error;
      if (b.error) throw b.error;
      if (!p.data) {
        const err = new Error("compte_introuvable"); err.code = "compte_introuvable"; throw err;
      }
      profil = p.data; persos = c.data || []; banque = b.data || { chests: 1, ah_earnings: 0, or_gains: 0, verified: false };
      catalogue = cat;
      afficherEntete();
      afficherPersos();
      afficherProfil();
      afficherBanque();
      montrer("membre");
      const voulu = location.hash.replace(/^#/, "");
      if (["profil", "personnages", "banque", "parametres"].indexOf(voulu) >= 0) onglets.activer("o-" + voulu);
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
      db.from("banks").select("chests,ah_earnings,or_gains,verified,updated_at").eq("account_id", uid).maybeSingle()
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
          V.el("h3", { "data-francais": "", texte: c.name }),
          V.el("div", { class: "meta" },
            V.el("span", { texte: heros(c.hero).nom }),
            V.el("span", { texte: "Niveau " + c.level }),
            V.el("span", { texte: V.nombre(c.power) + " RP" }),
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
        texte: c.name + " · niveau " + c.level }));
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
      V.nombre(c.power) + " RP",
      V.argent(c.silver),
      Number(c.gold) > 0 ? V.or(c.gold) : null,
      c.guild ? "Guilde : " + c.guild : null,
      c.title ? "Titre : " + c.title : null,
      c.vip_level > 0 ? "VIP " + c.vip_level + (c.premium_until && new Date(c.premium_until).getTime() > Date.now()
        ? " (actif jusqu'au " + V.date(c.premium_until) + ")" : "") : null,
      c.data && c.data.island_level ? "Île : niveau " + V.nombre(c.data.island_level) : null,
      "Mis à jour le " + V.dateHeure(c.updated_at)
    ].filter(Boolean);
    morceaux.forEach((m, i) => { if (i) infos.append(" · "); infos.append(m); });

    const equip = V.vider($("#d-equipement"));
    EMPLACEMENTS.forEach(([cle, libelle]) => {
      const idObjet = c.equipment && typeof c.equipment[cle] === "string" ? c.equipment[cle] : "";
      equip.append(V.el("div", { class: "emplacement" },
        idObjet ? caseObjet(catalogue.get(idObjet), idObjet, 1, "Équipé") : V.el("div", { class: "objet vide", "aria-hidden": "true" }),
        V.el("span", { texte: libelle })));
    });

    const sac = $("#d-sac");
    V.vider(sac).append(V.el("p", { class: "meta" }, V.el("span", { class: "chargement" }), " Chargement du sac…"));
    $("#d-sac-total").textContent = "";
    const r = await db.from("character_items").select("item_id,qty").eq("character_id", c.id).limit(1000);
    if (persoChoisi !== c.id) return;
    if (r.error) { V.vider(sac).append(V.el("p", { class: "vide-texte", texte: V.messageErreur(r.error) })); return; }
    grilleObjets(sac, r.data || [], "Le sac est vide.", "Dans le sac");
    $("#d-sac-total").textContent = totalObjets(r.data || []);
  }

  // ------------------------------------------------------------------ profil
  // Mêmes cultures que dans le jeu (Content.FARM_CROPS) : nom, objet récolté, quantité, minutes de pousse.
  const CULTURES = { berries: ["Baies rouges", "berries", 14, 20], cotton: ["Coton", "fiber", 12, 30], flax: ["Lin", "fiber_2", 10, 45] };
  let champsAffiches = [];  // [heure de récolte (ms), durée (ms), texte, barre]

  function afficherProfil() {
    const somme = (cle) => persos.reduce((s, c) => s + Number(c[cle] || 0), 0);
    const cases = [["Pièces d'argent", V.argent(somme("silver"))], ["Pièces d'or", V.or(somme("gold"))]];
    if (suivi) {
      const minutes = Math.floor(Number(suivi.heures || 0) * 60);
      cases.unshift(["Temps de jeu", minutes < 60 ? minutes + " min" : V.nombre(Math.floor(minutes / 60)) + " h " + String(minutes % 60).padStart(2, "0")]);
    }
    const zone = V.vider($("#r-chiffres"));
    cases.forEach(([nom, valeur]) => zone.append(V.el("div", null, V.el("dt", { texte: nom }), V.el("dd", null, valeur))));
    const derniere = persos.map((c) => c.updated_at).filter(Boolean).sort().pop();
    $("#r-date").textContent = !derniere ? "Joue une première partie avec ce compte pour remplir ton profil."
      : (persos.length > 1 ? "Total de tes " + persos.length + " personnages. " : "") + "Reçu du jeu le " + V.dateHeure(derniere) + "."
        + (suivi ? " Le temps de jeu est compté depuis le 22 décembre 2026." : "");

    const champs = V.vider($("#r-champs"));
    champsAffiches = [];
    let nombre = 0;
    persos.forEach((c) => {
      const parcelles = c.data && Array.isArray(c.data.island_plots) ? c.data.island_plots : [];
      let rang = 0;
      parcelles.forEach((p) => {
        if (!p || p.b !== "farm") return;
        rang++; nombre++;
        const culture = Object.prototype.hasOwnProperty.call(CULTURES, p.crop) ? CULTURES[p.crop] : null;
        const titre = "Champ " + rang + (persos.length > 1 ? " de " + c.name : "");
        const etat = V.el("p", { class: "meta" });
        const carte = V.el("div", { class: "carte champ-ile" });
        if (culture) {
          const duree = culture[3] * 60000, fin = Number(p.planted || 0) * 1000 + duree;
          const barre = V.el("progress", { max: 100, "aria-label": "Pousse : " + culture[0] });
          carte.append(V.vignette(catalogue.get(culture[1]), culture[1], culture[2]),
            V.el("div", null, V.el("h3", { texte: culture[0] }), V.el("p", { class: "meta", texte: titre }), etat, barre));
          champsAffiches.push([fin, duree, etat, barre]);
        } else {
          etat.textContent = "Vide, prêt à semer";
          carte.append(V.el("div", { class: "objet", "aria-hidden": "true" }), V.el("div", null, V.el("h3", { texte: titre }), etat));
        }
        champs.append(carte);
      });
    });
    if (!nombre) champs.append(V.el("p", { class: "vide-texte", texte: "Aucun champ pour l'instant. Construis-en un sur ton île, dans le jeu." }));
    avancerChamps();
  }

  function avancerChamps() {
    let prets = 0;
    champsAffiches.forEach(([fin, duree, etat, barre]) => {
      const reste = Math.min(duree, fin - Date.now());
      const pret = reste <= 0;
      if (pret) prets++;
      etat.textContent = pret ? "Prêt à récolter" : "Prêt dans " + Math.ceil(reste / 60000) + " min";
      etat.classList.toggle("pret", pret);
      barre.value = pret ? 100 : Math.round(100 * (1 - reste / duree));
    });
    $("#r-champs-total").textContent = champsAffiches.length ? prets + (prets > 1 ? " prêts" : " prêt") + " sur " + champsAffiches.length + (champsAffiches.length > 1 ? " semés" : " semé") : "";
  }
  setInterval(() => { if (!document.hidden) avancerChamps(); }, 15000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) avancerChamps(); });

  // ------------------------------------------------------------------ coffres
  // Ranger change seulement l'endroit où un objet se montre : les quantités restent celles du jeu.
  const VILLES = { vaelmyr: "Vaelmyr", valgivre: "Valgivre", noirval: "Noirval", ventclair: "Ventclair", portlune: "Portlune",
    boisclair: "Boisclair", brumeval: "Brumeval", ile: "Île, coffre d'Ylva" };
  let lieux = [];            // {cle, nom, ville, coffres, places, lignes}
  let lieu = null;
  let choisis = null;        // objets choisis pendant un déplacement, null hors déplacement

  async function afficherBanque() {
    V.vider($("#b-gains")).append(V.argent(banque.ah_earnings), " ", V.or(banque.or_gains));
    $("#b-encaisser").disabled = !(Number(banque.ah_earnings) > 0 || Number(banque.or_gains) > 0) || !persos.length;
    // Un objet a une ligne par ville. Tant que la base n'a pas les coffres par ville, tout est à Vaelmyr.
    const lire = (table, colonnes) => db.from(table).select(colonnes).eq("account_id", utilisateur.id);
    let r = await lire("bank_items", "item_id,qty,ville").limit(5000);
    if (r.error && r.error.code === "42703") r = await lire("bank_items", "item_id,qty").limit(1000);
    const parVille = await lire("banks", "coffres").maybeSingle();
    if (r.error) { V.vider($("#k-coffres")).append(V.el("p", { class: "vide-texte", texte: V.messageErreur(r.error) })); return; }
    const lignes = r.data || [], achetes = (!parVille.error && parVille.data && parVille.data.coffres) || {};
    lieux = Object.keys(VILLES).map((v) => ({ cle: v, ville: v, nom: VILLES[v], lignes: lignes.filter((x) => (x.ville || "vaelmyr") === v),
      coffres: v === "vaelmyr" ? Number(banque.chests) || 1 : Math.max(1, Number(achetes[v]) || 1) }))
      .filter((l) => l.ville === "vaelmyr" || l.lignes.length || l.coffres > 1);
    persos.forEach((c) => {
      const ile = c.data && c.data.island_store && typeof c.data.island_store === "object" ? c.data.island_store : {};
      const lignes = Object.keys(ile).filter((k) => Number(ile[k]) > 0).map((k) => ({ item_id: k, qty: Number(ile[k]) }));
      if (lignes.length) lieux.push({ cle: "ile-" + c.id, ville: null, nom: "Île, maisons (" + c.name + ")", coffres: 1, lignes });
    });
    const select = V.vider($("#k-lieu"));
    lieux.forEach((l) => {
      const garde = l.ville && suivi && suivi.rangement ? suivi.rangement[l.ville] : null;
      l.tri = garde ? garde.tri : "type";
      l.places = garde ? Object.assign({}, garde.places) : {};
      select.append(V.el("option", { value: l.cle, texte: l.nom }));
    });
    $("#k-lieu-champ").hidden = lieux.length < 2;
    lieu = lieux.find((l) => lieu && l.cle === lieu.cle) || lieux[0];
    select.value = lieu.cle;
    choisis = null;
    dessinerCoffres();
  }

  function trier(l) {
    const lignes = V.trierObjets(l.lignes, catalogue);
    const nom = (x) => (x.item ? x.item.name : x.item_id);
    if (l.tri === "rang") lignes.sort((a, b) => (b.item ? b.item.tier : 0) - (a.item ? a.item.tier : 0));
    if (l.tri === "nom") lignes.sort((a, b) => nom(a).localeCompare(nom(b), "fr"));
    if (l.tri === "quantite") lignes.sort((a, b) => Number(b.qty) - Number(a.qty));
    return lignes;
  }

  /** Répartit les objets : ceux que la personne a placés d'abord, puis les autres là où il reste de la place. */
  function repartir(l) {
    if (!l.ville) return [trier(l)];
    const coffres = Array.from({ length: l.coffres }, () => []);
    const lignes = trier(l), ou = new Map();
    const occupes = coffres.map(() => 0);
    lignes.forEach((x) => {
      const n = Number(l.places[x.item_id]) - 1;
      if (n >= 0 && n < l.coffres && occupes[n] < CASES_PAR_COFFRE) { ou.set(x, n); occupes[n]++; }
    });
    lignes.forEach((x) => {
      if (ou.has(x)) return;
      let n = occupes.findIndex((o) => o < CASES_PAR_COFFRE);
      if (n < 0) n = l.coffres - 1;
      ou.set(x, n); occupes[n]++;
    });
    lignes.forEach((x) => coffres[ou.get(x)].push(x));
    return coffres;
  }

  function dessinerCoffres() {
    const l = lieu, enCours = choisis !== null;
    $("#k-tri").value = l.tri;
    $("#k-actions").hidden = !l.ville || !suivi;
    $("#k-deplacer").hidden = l.coffres < 2;
    $("#k-deplacer").setAttribute("aria-pressed", String(enCours));
    $("#k-deplacer").textContent = enCours ? "Terminer" : "Déplacer des objets";
    $("#b-places").textContent = V.nombre(l.lignes.length) + (l.lignes.length > 1 ? " objets différents" : " objet")
      + (l.ville ? " · " + V.nombre(l.coffres * CASES_PAR_COFFRE) + " places · partagé par tous tes personnages" : " · à prendre sur ton île, dans le jeu");
    const zone = V.vider($("#k-coffres"));
    const coffres = repartir(l);
    coffres.forEach((lignes, i) => {
      const grille = V.el("div", { class: "objets" });
      lignes.forEach((x) => {
        const c = caseObjet(x.item, x.item_id, Number(x.qty), l.nom);
        if (enCours) {
          const b = V.el("button", { type: "button", class: "choix-objet", "aria-pressed": String(choisis.has(x.item_id)), "aria-label": c.getAttribute("aria-label"),
            onclick: () => { if (!choisis.delete(x.item_id)) choisis.add(x.item_id); b.setAttribute("aria-pressed", String(choisis.has(x.item_id))); aide(); } },
            V.vignette(x.item, x.item_id, Number(x.qty)));
          grille.append(b);
        } else grille.append(c);
      });
      if (!lignes.length) grille.append(V.el("p", { class: "vide-texte", texte: "Ce coffre est vide." }));
      zone.append(V.el("section", { class: "bloc coffre" },
        V.el("div", { class: "bloc-titre" }, V.el("h3", { texte: l.ville ? "Coffre " + (i + 1) : l.nom }),
          V.el("span", { class: "meta", texte: l.ville ? lignes.length + " / " + CASES_PAR_COFFRE : "" })), grille));
    });
    aide();
  }

  function aide() {
    $("#k-aide").hidden = choisis === null;
    if (choisis === null) return;
    const n = choisis.size;
    $("#k-aide-texte").textContent = n ? n + (n > 1 ? " objets choisis. Mets-les dans :" : " objet choisi. Mets-le dans :") : "Clique sur les objets à déplacer.";
    const cibles = V.vider($("#k-cibles"));
    if (n) for (let i = 1; i <= lieu.coffres; i++) {
      cibles.append(V.el("button", { type: "button", class: "btn btn-contour btn-petit", onclick: (e) => deplacer(i, e.currentTarget) }, "Coffre " + i));
    }
  }

  async function enregistrer(tri, places, bouton, fait) {
    const l = lieu;
    if (!l.ville || !suivi) { l.tri = tri; dessinerCoffres(); return; }
    const envoyer = async () => {
      try {
        const r = await V.rpc("coffre_ranger", { p_ville: l.ville, p_tri: tri, p_places: places });
        l.tri = r.tri; l.places = r.places;
        if (!suivi.rangement) suivi.rangement = {};
        suivi.rangement[l.ville] = { tri: r.tri, places: r.places };
        if (choisis) choisis = new Set();
        if (fait) V.toast(fait, "ok");
      } catch (err) { V.toast(V.messageErreur(err), "erreur"); }
      if (lieu === l) dessinerCoffres();
    };
    if (bouton) await V.occupe(bouton, envoyer); else await envoyer();
  }

  function deplacer(numero, bouton) {
    // On fixe la place de tous les objets : déplacer l'un ne fait pas bouger les autres.
    const places = {}, comptes = {};
    repartir(lieu).forEach((lignes, i) => lignes.forEach((x) => { places[x.item_id] = choisis.has(x.item_id) ? numero : i + 1; }));
    Object.keys(places).forEach((k) => { comptes[places[k]] = (comptes[places[k]] || 0) + 1; });
    if (comptes[numero] > CASES_PAR_COFFRE) { V.toast("Le coffre " + numero + " n'a pas assez de place.", "erreur"); return; }
    enregistrer(lieu.tri, places, bouton, "Rangé dans le coffre " + numero + ".");
  }

  $("#k-lieu").addEventListener("change", (e) => { lieu = lieux.find((l) => l.cle === e.target.value) || lieux[0]; choisis = null; dessinerCoffres(); });
  $("#k-tri").addEventListener("change", (e) => { if (lieu) enregistrer(e.target.value, lieu.places); });
  $("#k-auto").addEventListener("click", (e) => { if (lieu) { choisis = null; enregistrer(lieu.tri, {}, e.currentTarget, "Tout est rangé."); } });
  $("#k-deplacer").addEventListener("click", () => { choisis = choisis === null ? new Set() : null; dessinerCoffres(); });

  let requeteEncaisser = V.uuid();
  $("#b-encaisser").addEventListener("click", (e) => {
    const perso = $("#b-perso").value;
    if (!perso) return;
    V.occupe(e.currentTarget, async () => {
      try {
        const r = await V.rpc("hdv_encaisser", { p_character: perso, p_request: requeteEncaisser });
        requeteEncaisser = V.uuid();
        V.toast(V.nombre(r.montant) + " pièces d'argent" + (Number(r.or) > 0 ? " et " + V.nombre(r.or) + " or" : "") + " encaissés.", "ok");
        await recharger();
      } catch (err) {
        if (err.code) requeteEncaisser = V.uuid(); // réponse du serveur : nouvelle requête au prochain essai
        V.toast(V.messageErreur(err), "erreur");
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
      } catch (err) {
        const message = err.message === "abonnement_vip_a_resilier"
          ? "Résilie ton abonnement dans la boutique et ferme tout paiement en cours avant de supprimer ton compte."
          : V.messageErreur(err);
        V.message(msgParametres, message, "erreur");
      }
    });
  });
})();
