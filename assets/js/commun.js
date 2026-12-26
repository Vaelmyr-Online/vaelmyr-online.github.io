/* =====================================================================
   Vaelmyr Online : outils communs à toutes les pages
   Règle de sécurité : tout texte venant de la base ou d'un joueur est
   inséré avec textContent (jamais innerHTML).
   ===================================================================== */
(function () {
  "use strict";
  const V = (window.V = window.V || {});

  // ------------------------------------------------------------------ DOM
  V.$ = (s, r) => (r || document).querySelector(s);
  V.$$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  V.vider = (e) => { while (e && e.firstChild) e.removeChild(e.firstChild); return e; };

  /** Crée un élément. attrs : class, texte, dataset, on<événement>, autres attributs. */
  V.el = function (tag, attrs) {
    const e = document.createElement(tag);
    if (attrs) {
      for (const k of Object.keys(attrs)) {
        const v = attrs[k];
        if (v === null || v === undefined || v === false) continue;
        if (k === "class") e.className = v;
        else if (k === "texte") e.textContent = String(v);
        else if (k === "dataset") Object.assign(e.dataset, v);
        else if (k.slice(0, 2) === "on" && typeof v === "function") e.addEventListener(k.slice(2), v);
        else e.setAttribute(k, v === true ? "" : String(v));
      }
    }
    for (let i = 2; i < arguments.length; i++) ajouter(e, arguments[i]);
    return e;
  };
  function ajouter(parent, enfant) {
    if (enfant === null || enfant === undefined || enfant === false) return;
    if (Array.isArray(enfant)) { enfant.forEach((c) => ajouter(parent, c)); return; }
    parent.append(enfant instanceof Node ? enfant : document.createTextNode(String(enfant)));
  }

  // ------------------------------------------------------------------ icônes (traits simples, 24 x 24)
  const ICONES = {
    pc: "M4 4.5h16a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 15V6A1.5 1.5 0 0 1 4 4.5zM8 20.5h8M12 16.5v4",
    android: "M8.5 2.5h7a2 2 0 0 1 2 2v15a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2v-15a2 2 0 0 1 2-2zM10.5 18.5h3",
    iphone: "M8.5 2.5h7a2.5 2.5 0 0 1 2.5 2.5v14a2.5 2.5 0 0 1-2.5 2.5h-7A2.5 2.5 0 0 1 6 19V5a2.5 2.5 0 0 1 2.5-2.5zM10 5h4",
    telecharger: "M12 3.5v11.5M7 10l5 5 5-5M4.5 19.5h15",
    info: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5.5M12 7.6v.1",
    fermer: "M6 6l12 12M18 6L6 18",
    fleche: "M5 12h14M13 6l6 6-6 6",
    copier: "M9 9h10v11H9zM5 15V4h10",
    verifie: "M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6zM9 12l2 2 4-4",
    cadenas: "M6.5 10.5h11a1.5 1.5 0 0 1 1.5 1.5v7.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19.5V12a1.5 1.5 0 0 1 1.5-1.5zM8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3",
    deconnexion: "M15 4.5h3.5a1.5 1.5 0 0 1 1.5 1.5v12a1.5 1.5 0 0 1-1.5 1.5H15M10 16.5l-4.5-4.5L10 7.5M5.5 12H15",
    reglages: "M12 15.2a3.200 3.200 0 1 0 0-6.400 3.200 3.200 0 0 0 0 6.400zM19.400 13.5a7.600 7.600 0 0 0 0-3l2-1.500-2-3.500-2.400 1a7.600 7.600 0 0 0-2.600-1.500L14 2.500h-4l-.4 2.500A7.600 7.600 0 0 0 7 6.500l-2.400-1-2 3.500 2 1.5a7.600 7.600 0 0 0 0 3l-2 1.500 2 3.500 2.400-1a7.600 7.600 0 0 0 2.600 1.500l.4 2.500h4l.4-2.5a7.600 7.600 0 0 0 2.600-1.500l2.400 1 2-3.500z",
    compte: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20c.8-3.600 3.700-5.500 7.500-5.500s6.700 1.900 7.500 5.500",
    pieces: "M9 4c3.3 0 6 1.3 6 3s-2.7 3-6 3-6-1.3-6-3 2.7-3 6-3zM3 7v4c0 1.7 2.7 3 6 3s6-1.3 6-3V7M9 14v3c0 1.7 2.7 3 6 3s6-1.3 6-3v-4c0-1.7-2.7-3-6-3"
  };
  V.icone = function (nom, classe) {
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.8");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    if (classe) svg.setAttribute("class", classe);
    const p = document.createElementNS(NS, "path");
    p.setAttribute("d", ICONES[nom] || ICONES.info);
    svg.append(p);
    return svg;
  };

  // ------------------------------------------------------------------ formats
  const LOCALE = document.documentElement.lang === "en" ? "en-GB" : "fr-FR";
  const NF = new Intl.NumberFormat(LOCALE);
  const DF = new Intl.DateTimeFormat(LOCALE, { day: "numeric", month: "long", year: "numeric" });
  const DHF = new Intl.DateTimeFormat(LOCALE, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  V.nombre = (n) => NF.format(Number(n) || 0);
  V.date = function (iso) {
    if (!iso) return "";
    const d = new Date(String(iso).length === 10 ? iso + "T12:00:00" : iso);
    return isNaN(d.getTime()) ? "" : DF.format(d);
  };
  V.dateHeure = function (iso) {
    const d = new Date(iso);
    return isNaN(d.getTime()) ? "" : DHF.format(d);
  };
  V.duree = function (ms) {
    if (!(ms > 0)) return "terminée";
    const min = Math.floor(ms / 60000);
    const j = Math.floor(min / 1440), h = Math.floor((min % 1440) / 60), m = min % 60;
    if (j) return j + " j " + h + " h";
    if (h) return h + " h " + String(m).padStart(2, "0");
    return Math.max(1, m) + " min";
  };
  /** Montant en pièces d'argent, avec la petite pièce dessinée en CSS. */
  V.argent = function (n, classe) {
    return V.el("span", { class: "argent" + (classe ? " " + classe : ""), title: "pièces d'argent" }, V.nombre(n));
  };
  V.or = (n) => V.el("span", { class: "argent or", title: "pièces d'or" }, V.nombre(n));

  // ------------------------------------------------------------------ messages
  V.toast = function (texte, type, duree) {
    let zone = V.$(".toasts");
    if (!zone) {
      zone = V.el("div", { class: "toasts", "aria-live": "polite" });
      document.body.append(zone);
    }
    const t = V.el("div", { class: "toast " + (type || ""), role: type === "erreur" ? "alert" : "status" }, texte);
    zone.append(t);
    setTimeout(() => t.remove(), duree || 6000);
  };
  /** Affiche un message dans un bloc .message (type : ok, erreur, info). Texte vide = masquer. */
  V.message = function (bloc, texte, type) {
    if (!bloc) return;
    bloc.hidden = !texte;
    bloc.className = "message message-" + (type || "info");
    bloc.textContent = texte || "";
  };

  V.ERREURS = {
    non_connecte: "Connecte-toi pour continuer.",
    requete_invalide: "Requête invalide. Recharge la page et réessaie.",
    hdv_ferme: "L'hôtel des ventes est fermé pour le moment.",
    compte_introuvable: "Compte introuvable.",
    coffre_inconnu: "Ce coffre n'existe pas. Recharge la page.",
    coffre_plein: "Ce coffre est plein.",
    compte_suspendu: "Ton compte est suspendu.",
    trop_de_requetes: "Doucement ! Trop d'actions en peu de temps. Réessaie dans une minute.",
    personnage_en_jeu: "Tu es en train de jouer : achète et vends directement dans le jeu. Le site reprend la main quelques minutes après ta partie.",
    duree_invalide: "Durée invalide.",
    quantite_invalide: "Quantité invalide.",
    prix_invalide: "Prix invalide.",
    objet_non_echangeable: "Cet objet ne peut pas être vendu.",
    trop_d_annonces: "Tu as déjà le nombre maximal d'annonces en cours.",
    personnage_introuvable: "Personnage introuvable.",
    compte_non_verifie: "Lance le jeu une fois avec ce compte : tes personnages arriveront ici et le commerce s'ouvrira.",
    jouer_dabord: "Le commerce s'ouvre après 30 minutes de jeu en ligne.",
    compte_de_test: "Ce compte sert aux essais du jeu : il ne peut ni acheter, ni vendre, ni entrer au classement.",
    compte_en_verification: "Tes gains récents sont inhabituels : ton commerce est en pause. Il se rouvre tout seul en jouant.",
    or_en_verification: "Tes gains d'or récents sont inhabituels : la vente d'or est en pause.",
    or_insuffisant: "Pas assez d'or sur ce personnage.",
    trop_d_ordres: "Tu as déjà 10 ordres en cours : annules-en un.",
    ordre_contre_toi: "Tu as déjà un ordre en face à ce prix : annule-le d'abord.",
    ordre_introuvable: "Cet ordre est déjà terminé.",
    banque_pleine: "Ta banque est pleine : fais de la place dans le jeu d'abord.",
    argent_insuffisant: "Pas assez d'argent sur ce personnage.",
    quantite_insuffisante: "Quantité insuffisante.",
    annonce_introuvable: "Cette annonce n'existe plus.",
    annonce_terminee: "Cette annonce est terminée.",
    achat_propre_annonce: "Tu ne peux pas acheter ta propre annonce.",
    rien_a_encaisser: "Rien à encaisser pour l'instant.",
    pseudo_invalide: "Pseudo invalide : 3 à 16 caractères (lettres, chiffres, espace, - _ ').",
    pseudo_pris: "Ce pseudo est déjà pris.",
    confirmation_incorrecte: "La confirmation ne correspond pas à ton pseudo.",
    donnees_invalides: "Vérifie les champs du formulaire.",
    erreur_interne: "Une erreur inattendue s'est produite. Réessaie plus tard.",
    // Authentification (codes Supabase Auth)
    invalid_credentials: "E-mail ou mot de passe incorrect.",
    email_not_confirmed: "Confirme d'abord ton adresse : ouvre le lien reçu par e-mail.",
    user_already_exists: "Un compte existe déjà avec cet e-mail.",
    email_exists: "Un compte existe déjà avec cet e-mail.",
    weak_password: "Mot de passe trop faible : choisis-en un plus long et plus varié.",
    same_password: "Choisis un mot de passe différent de l'ancien.",
    over_email_send_rate_limit: "Trop d'e-mails envoyés. Réessaie un peu plus tard.",
    over_request_rate_limit: "Trop de tentatives. Réessaie dans quelques minutes.",
    email_address_not_authorized: "L'envoi d'e-mails n'est pas encore activé sur ce site. Réessaie bientôt.",
    email_address_invalid: "Adresse e-mail invalide.",
    validation_failed: "Vérifie les champs du formulaire.",
    signup_disabled: "Les inscriptions sont fermées pour le moment.",
    session_not_found: "Ta session a expiré. Reconnecte-toi.",
    reauthentication_needed: "Pour changer ton mot de passe, reconnecte-toi d'abord.",
    otp_expired: "Ce lien a expiré. Demande-en un nouveau.",
    captcha_failed: "La vérification anti-robot a échoué. Réessaie."
  };
  V.messageErreur = function (err) {
    if (!err) return V.ERREURS.erreur_interne;
    if (typeof err === "string") return V.ERREURS[err] || V.ERREURS.erreur_interne;
    const code = err.code || err.erreur || "";
    if (V.ERREURS[code]) return V.ERREURS[code];
    if (err.status === 429) return V.ERREURS.trop_de_requetes;
    if (/fetch|network|load failed/i.test(String(err.message || ""))) return "Impossible de joindre le serveur. Vérifie ta connexion.";
    if (err.code === "PGRST202" || err.code === "42883") return "Cette fonction n'est pas encore installée sur le serveur.";
    return V.ERREURS.erreur_interne;
  };

  V.uuid = function () {
    if (window.crypto && typeof crypto.randomUUID === "function") return crypto.randomUUID();
    const b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
    return h.slice(0, 8) + "-" + h.slice(8, 12) + "-" + h.slice(12, 16) + "-" + h.slice(16, 20) + "-" + h.slice(20);
  };

  // ------------------------------------------------------------------ Supabase
  // Réseau mobile capricieux : une requête sans réponse est abandonnée au lieu de bloquer la page
  const DELAI_REQUETE = 12000;
  function fetchLimite(url, options) {
    const o = options || {};
    const arret = new AbortController();
    const minuteur = setTimeout(() => arret.abort(), DELAI_REQUETE);
    if (o.signal) {
      if (o.signal.aborted) arret.abort();
      else o.signal.addEventListener("abort", () => arret.abort(), { once: true });
    }
    return fetch(url, Object.assign({}, o, { signal: arret.signal })).finally(() => clearTimeout(minuteur));
  }

  let client = null;
  V.db = function () {
    if (client) return client;
    const c = window.VAELMYR_CONFIG;
    if (!window.supabase || !c) throw new Error("supabase_absent");
    client = window.supabase.createClient(c.supabaseUrl, c.supabaseCle, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
      global: { fetch: fetchLimite }
    });
    return client;
  };
  /** Appelle une fonction SQL. Lève une erreur avec .code si la réponse est {ok:false}. */
  V.rpc = async function (nom, params) {
    const r = await V.db().rpc(nom, params || {});
    if (r.error) throw r.error;
    const data = r.data;
    if (data && typeof data === "object" && !Array.isArray(data) && data.ok === false) {
      const e = new Error(data.erreur || "erreur_interne");
      e.code = data.erreur || "erreur_interne";
      throw e;
    }
    return data;
  };
  V.session = async function () {
    const r = await V.db().auth.getSession();
    return r.data ? r.data.session : null;
  };

  // Catalogue des objets (nom, icône, tier...), gardé une heure dans l'onglet
  const CLE_CATALOGUE = "vaelmyr-catalogue-v2";
  V.catalogue = async function () {
    if (V._catalogue) return V._catalogue;
    try {
      const s = JSON.parse(sessionStorage.getItem(CLE_CATALOGUE) || "null");
      if (s && Date.now() - s.t < 3600 * 1000 && Array.isArray(s.items) && s.items.length) {
        V._catalogue = indexer(s.items);
        return V._catalogue;
      }
    } catch (e) { /* stockage indisponible : on relit la base */ }
    const items = [];
    for (let debut = 0; debut < 10000; debut += 1000) { // la base rend 1000 lignes au plus à la fois
      const r = await V.db().from("items").select("id,name,type,category,tier,icon,base_price,tradeable").order("id").range(debut, debut + 999);
      if (r.error) throw r.error;
      items.push(...r.data);
      if (r.data.length < 1000) break;
    }
    try { sessionStorage.setItem(CLE_CATALOGUE, JSON.stringify({ t: Date.now(), items: items })); } catch (e) { /* plein ou bloqué */ }
    V._catalogue = indexer(items);
    return V._catalogue;
  };
  function indexer(items) {
    const m = new Map();
    items.forEach((i) => m.set(i.id, i));
    return m;
  }

  V.CATEGORIES = {
    class_weapon: "Armes de classe", gear: "Équipement", tool: "Outils", resource: "Ressources",
    material: "Matériaux", consumable: "Consommables", trophy: "Trophées et coffres", mount: "Montures"
  };
  V.HEROS = {
    gardien: { nom: "Gardien", role: "Tank" }, pretre: { nom: "Prêtre", role: "Soigneur" },
    archer: { nom: "Archer", role: "Dégâts à distance" }, mage: { nom: "Mage", role: "Magie de zone" },
    berserker: { nom: "Berserker", role: "Corps à corps" }, assassin: { nom: "Assassin", role: "Frappe rapide" }
  };

  const RE_ICONE = /^[a-z0-9_]{1,64}$/;
  const ICONE_INCONNUE = "assets/img/objet-inconnu.svg";
  V.urlIcone = function (item, id) {
    const n = (item && (item.icon || item.id)) || id || "";
    return RE_ICONE.test(n) ? "assets/icons/items/" + n + ".webp" : ICONE_INCONNUE;
  };
  /** Case d'objet : icône, quantité, couleur du tier, nom au survol. */
  V.vignette = function (item, id, qte) {
    const tier = item && item.tier ? Math.min(12, Math.max(1, item.tier)) : 0;
    const nom = item ? item.name : id;
    const img = V.el("img", { src: V.urlIcone(item, id), alt: "", loading: "lazy", width: 96, height: 96 });
    img.addEventListener("error", () => { img.src = ICONE_INCONNUE; }, { once: true });
    const titre = nom + (tier ? " (T" + tier + ")" : "") + (qte > 1 ? " × " + V.nombre(qte) : "");
    return V.el("div", { class: "objet", "data-tier": tier || null, title: titre, role: "img", "aria-label": titre },
      img,
      tier ? V.el("span", { class: "tier t" + tier, texte: "T" + tier }) : null,
      qte > 1 ? V.el("span", { class: "qte", texte: qte >= 100000 ? Math.floor(qte / 1000) + "k" : V.nombre(qte) }) : null);
  };

  /** Fiche d'un objet, ouverte en cliquant sur sa case (utile sur téléphone, où rien ne s'affiche au survol). */
  V.fiche = function (item, id, qte, lieu) {
    let d = V.$("#fiche-objet");
    if (!d) {
      d = V.el("dialog", { class: "boite", id: "fiche-objet", "aria-label": "Détail de l'objet" });
      d.addEventListener("click", (e) => { if (e.target === d) d.close(); });
      document.body.append(d);
    }
    const ligne = (l, v) => V.el("div", null, V.el("span", { texte: l }), v instanceof Node ? v : V.el("span", { texte: v }));
    V.vider(d).append(V.el("div", { class: "formulaire" },
      V.el("div", { class: "annonce-objet" }, V.vignette(item, id, 0),
        V.el("div", null, V.el("strong", { texte: item ? item.name : id }),
          V.el("small", { texte: item ? (item.tier ? "T" + item.tier + " · " : "") + item.type : "Objet inconnu" }))),
      V.el("div", { class: "resume" },
        qte ? ligne(lieu || "Quantité", V.nombre(qte)) : null,
        item && item.tradeable ? ligne("Prix conseillé", V.argent(item.base_price)) : null,
        item && !item.tradeable ? ligne("Vente", "impossible") : null),
      V.el("div", { class: "boite-actions" },
        V.el("button", { type: "button", class: "btn btn-discret", texte: "Fermer", onclick: () => d.close() }))));
    if (typeof d.showModal === "function") d.showModal();
  };

  /** Trie des lignes {item_id, qty} : catégorie, puis tier décroissant, puis nom. */
  V.trierObjets = function (lignes, catalogue) {
    const ordre = Object.keys(V.CATEGORIES);
    const nom = (l) => (l.item ? l.item.name : l.item_id) || "";
    return (lignes || []).map((l) => Object.assign({ item: catalogue ? catalogue.get(l.item_id) : null }, l)).sort((a, b) => {
      const ca = a.item ? ordre.indexOf(a.item.category) : 99, cb = b.item ? ordre.indexOf(b.item.category) : 99;
      if (ca !== cb) return ca - cb;
      const ta = a.item ? a.item.tier : 0, tb = b.item ? b.item.tier : 0;
      if (ta !== tb) return tb - ta;
      return nom(a).localeCompare(nom(b), "fr");
    });
  };

  // ------------------------------------------------------------------ interface
  /** Onglets accessibles (flèches, Début, Fin). quandActif(id) est appelé à chaque changement. */
  V.onglets = function (liste, quandActif) {
    const boutons = V.$$('[role="tab"]', liste);
    function activer(b, focus) {
      boutons.forEach((x) => {
        const actif = x === b;
        x.setAttribute("aria-selected", String(actif));
        x.tabIndex = actif ? 0 : -1;
        const p = document.getElementById(x.getAttribute("aria-controls"));
        if (p) p.hidden = !actif;
      });
      if (focus) b.focus();
      if (quandActif) quandActif(b.id);
    }
    boutons.forEach((b, i) => {
      b.tabIndex = b.getAttribute("aria-selected") === "true" ? 0 : -1;
      b.addEventListener("click", () => activer(b));
      b.addEventListener("keydown", (e) => {
        let j = null;
        if (e.key === "ArrowRight") j = (i + 1) % boutons.length;
        else if (e.key === "ArrowLeft") j = (i - 1 + boutons.length) % boutons.length;
        else if (e.key === "Home") j = 0;
        else if (e.key === "End") j = boutons.length - 1;
        if (j !== null) { e.preventDefault(); activer(boutons[j], true); }
      });
    });
    return {
      activer(id) { const b = boutons.find((x) => x.id === id); if (b) activer(b); },
      actif() { const b = boutons.find((x) => x.getAttribute("aria-selected") === "true"); return b ? b.id : null; }
    };
  };

  /** Désactive le bouton pendant une action asynchrone (évite les doubles clics). */
  V.occupe = async function (bouton, action) {
    if (bouton && bouton.disabled) return undefined;
    if (bouton) { bouton.disabled = true; bouton.setAttribute("aria-busy", "true"); }
    try { return await action(); }
    finally { if (bouton) { bouton.disabled = false; bouton.removeAttribute("aria-busy"); } }
  };

  /** Action sensible : le premier clic demande confirmation, le second (dans les 6 s) agit. */
  V.deuxiemeClic = function (bouton, texteConfirmation) {
    if (bouton.dataset.confirmer === "1") {
      delete bouton.dataset.confirmer;
      bouton.textContent = bouton.dataset.texte || bouton.textContent;
      clearTimeout(Number(bouton.dataset.minuteur));
      return true;
    }
    bouton.dataset.texte = bouton.textContent;
    bouton.dataset.confirmer = "1";
    bouton.textContent = texteConfirmation;
    bouton.dataset.minuteur = String(setTimeout(() => {
      delete bouton.dataset.confirmer;
      bouton.textContent = bouton.dataset.texte;
    }, 6000));
    return false;
  };

  // ------------------------------------------------------------------ en-tête, pied de page
  // ------------------------------------------------------------------ réglages du site (gardés par saison.js)
  function poserReglages(nav) {
    const R = window.VAELMYR_REGLAGES;
    if (!nav || !R) return;
    const b = V.el("button", { type: "button", class: "btn btn-discret btn-petit bouton-reglages", "aria-label": "Paramètres du site", title: "Paramètres du site", "aria-haspopup": "dialog",
      onclick: () => ouvrirReglages(R) }, V.icone("reglages"), V.el("span", { texte: "Paramètres du site" }));
    nav.append(b);
  }

  function ouvrirReglages(R) {
    let d = V.$("#reglages");
    if (d) { d.showModal(); return; }
    const groupe = (nom, titre, choix, image) => V.el("fieldset", { class: "reglage" + (image ? " reglage-images" : "") }, V.el("legend", { texte: titre }),
      V.el("div", null, choix.map(([v, l]) => V.el("label", null,
        V.el("input", { type: "radio", name: "reglage-" + nom, value: v, checked: R.valeurs[nom] === v ? "" : null,
          onchange: () => { R.changer(nom, v); if (nom === "langue") location.reload(); } }),
        image ? (image[v] ? V.el("img", { src: "assets/img/curseur/" + image[v], alt: "", width: 40, height: 40 }) : V.svgFleche()) : null,
        V.el("span", { texte: l, lang: nom === "langue" ? v : null })))));
    const coche = (nom, titre, oui, non) => V.el("label", { class: "reglage-coche" },
      V.el("input", { type: "checkbox", checked: R.valeurs[nom] === oui ? "" : null, onchange: (e) => R.changer(nom, e.target.checked ? oui : non) }), V.el("span", { texte: titre }));
    const souris = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    d = V.el("dialog", { class: "boite boite-reglages", id: "reglages", "aria-labelledby": "reglages-titre", onclick: (e) => { if (e.target === d) d.close(); } },
      V.el("div", null,
        V.el("h2", { id: "reglages-titre", texte: "Paramètres du site" }),
        groupe("langue", "Langue", [["fr", "Français"], ["en", "English"]]),
        R.valeurs.langue === "en" ? V.el("p", { class: "meta", texte: "Le jeu est en français : les noms d'objets et de compétences restent ceux du jeu." }) : null,
        souris ? groupe("curseur", "Curseur de la souris", [["acier", "Dague d'acier"], ["feu", "Dague de feu"], ["givre", "Dague de givre"], ["ordinateur", "Curseur de l'ordinateur"]],
          { acier: "dague-2x.png", feu: "feu-2x.png", givre: "givre-2x.png", ordinateur: "" }) : null,
        souris ? groupe("taille", "Taille du curseur", [["normale", "Normale"], ["grande", "Grande"]]) : null,
        coche("animations", "Réduire les animations", "non", "oui"),
        coche("texte", "Texte plus grand", "grand", "normal"),
        V.el("p", { class: "meta", texte: "Tes choix restent sur cet appareil, avec ou sans compte." }),
        V.el("div", { class: "boite-actions" },
          V.el("button", { type: "button", class: "btn btn-discret", texte: "Remettre comme au début", onclick: () => {
            const anglais = R.valeurs.langue === "en";
            R.remettre(); d.close(); d.remove();
            if (anglais) location.reload();
          } }),
          V.el("button", { type: "button", class: "btn btn-or", texte: "Fermer", onclick: () => d.close() }))));
    document.body.append(d);
    d.showModal();
  }
  V.svgFleche = function () { // flèche ordinaire, pour montrer le curseur de l'ordinateur
    const NS = "http://www.w3.org/2000/svg";
    const s = document.createElementNS(NS, "svg"), p = document.createElementNS(NS, "path");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("width", "40"); s.setAttribute("height", "40"); s.setAttribute("aria-hidden", "true");
    p.setAttribute("d", "M5 2v17l4.200-4 2.600 6 2.800-1.200-2.600-5.800H18z"); p.setAttribute("fill", "#fff"); p.setAttribute("stroke", "#10131f"); p.setAttribute("stroke-width", "1.4");
    s.append(p);
    return s;
  };

  function initPage() {
    const bouton = V.$(".menu-bouton");
    const nav = V.$("#nav");
    if (bouton && nav) {
      bouton.addEventListener("click", () => {
        const ouvert = nav.classList.toggle("ouvert");
        bouton.setAttribute("aria-expanded", String(ouvert));
      });
      nav.addEventListener("click", (e) => {
        if (e.target.closest("a")) { nav.classList.remove("ouvert"); bouton.setAttribute("aria-expanded", "false"); }
      });
    }
    poserReglages(nav);
    ecrireNom(nomGarde());
    // L'hôtel des ventes se passe dans le jeu : plus de lien, même sur une page qui le garde
    V.$$('.entete a[href="hotel-des-ventes.html"], .pied a[href="hotel-des-ventes.html"]').forEach((a) => (a.closest(".pied li") || a).remove());
    const page = document.body.dataset.page;
    V.$$(".nav a[data-page]").forEach((a) => { if (a.dataset.page === page) a.setAttribute("aria-current", "page"); });
    V.$$("[data-annee]").forEach((e) => { e.textContent = String(new Date().getFullYear()); });
    const d = window.VAELMYR_DONNEES;
    if (d) {
      V.$$("[data-version]").forEach((e) => { e.textContent = d.canal + " " + d.version; });
      V.$$("[data-date-version]").forEach((e) => { e.textContent = V.date(d.date); });
    }
  }
  // Nom du compte connecté, sur toutes les pages. Le pseudo vient du joueur : toujours affiché comme du texte simple.
  const CLE_PSEUDO = "vaelmyr-pseudo";
  const CLE_SESSION = "sb-tmdqatevntvcuxzfsney-auth-token"; // écrite par supabase-js, voir config.js
  function sessionGardee() {
    try {
      const s = JSON.parse(localStorage.getItem(CLE_SESSION) || "null");
      return s && s.user && s.user.id && s.refresh_token ? s : null;
    } catch (e) { return null; }
  }
  function ecrireNom(pseudo) {
    const b = V.$("#bouton-compte");
    if (!b) return;
    const nom = typeof pseudo === "string" ? pseudo.trim().slice(0, 24) : "";
    b.classList.toggle("connecte", !!nom);
    V.vider(b);
    if (!nom) { b.textContent = "Mon compte"; b.removeAttribute("aria-label"); b.removeAttribute("title"); return; }
    b.append(V.icone("compte"), V.el("span", { "data-francais": "", texte: nom }));
    b.setAttribute("aria-label", "Mon compte, connecté : " + nom);
    b.title = "Connecté : " + nom;
  }
  function nomGarde() {
    const s = sessionGardee();
    if (!s) return "";
    try {
      const g = JSON.parse(localStorage.getItem(CLE_PSEUDO) || "null");
      if (g && g.id === s.user.id) return g.pseudo;
    } catch (e) { /* on prend le nom donné à l'inscription */ }
    return s.user.user_metadata ? s.user.user_metadata.pseudo : "";
  }
  /** Appelé par les pages qui lisent le profil : affiche le pseudo et le retient pour les autres pages. */
  V.majBoutonCompte = function (pseudo) {
    ecrireNom(pseudo);
    try {
      const s = sessionGardee();
      if (pseudo && s) localStorage.setItem(CLE_PSEUDO, JSON.stringify({ id: s.user.id, pseudo: pseudo }));
      else if (!pseudo) localStorage.removeItem(CLE_PSEUDO);
    } catch (e) { /* stockage bloqué : le nom s'affiche seulement sur cette page */ }
  };
  window.addEventListener("storage", (e) => { if (!e.key || e.key === CLE_PSEUDO || /-auth-token$/.test(e.key)) ecrireNom(nomGarde()); });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initPage);
  else initPage();
})();
