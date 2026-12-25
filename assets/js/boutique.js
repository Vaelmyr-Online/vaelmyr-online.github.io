/* Neige de la boutique, seulement en habit de Noël et si l'appareil accepte les animations. */
(function () {
  "use strict";
  const toile = document.getElementById("neige");
  if (!toile || !document.documentElement.classList.contains("noel")) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const ctx = toile.getContext("2d");
  let l = 0, h = 0, flocons = [], avant = 0, visible = true;
  const hasard = (a, b) => a + Math.random() * (b - a);
  const neuf = (y) => ({ x: hasard(0, l), y, r: hasard(1, 3.2), v: hasard(18, 48), d: hasard(0, 6.28), o: hasard(0.45, 0.95) });
  function taille() {
    const k = Math.min(window.devicePixelRatio || 1, 2);
    l = toile.clientWidth; h = toile.clientHeight;
    toile.width = l * k; toile.height = h * k;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    flocons = Array.from({ length: Math.min(110, Math.round(l / 11)) }, () => neuf(hasard(0, h)));
  }
  function image(t) {
    if (!visible) { avant = 0; return; }
    const dt = avant ? Math.min((t - avant) / 1000, 0.05) : 0;
    avant = t;
    ctx.clearRect(0, 0, l, h);
    ctx.fillStyle = "#fff";
    for (const f of flocons) {
      f.y += f.v * dt; f.x += Math.sin(t / 1400 + f.d) * 12 * dt;
      if (f.y > h + 4) Object.assign(f, neuf(-4));
      ctx.globalAlpha = f.o;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.29); ctx.fill();
    }
    requestAnimationFrame(image);
  }
  taille();
  window.addEventListener("resize", taille);
  new IntersectionObserver((e) => {
    const v = e[0].isIntersecting;
    if (v && !visible) { visible = true; requestAnimationFrame(image); } else visible = v;
  }).observe(toile);
  requestAnimationFrame(image);
})();

(function () {
  "use strict";
  const V = window.V;
  const statut = document.getElementById("statut-boutique");
  const connexion = document.getElementById("connexion-boutique");
  const choix = document.getElementById("choix-personnage");
  const selecteur = document.getElementById("personnage-boutique");
  const statutVip = document.getElementById("statut-vip");
  const boutons = [...document.querySelectorAll("button[data-pack], button[data-vip-or], button[data-vip-eur], #portail-vip")];
  const adresse = new URL("/functions/v1/boutique-paiements", window.VAELMYR_CONFIG.supabaseUrl);
  const page = new URL(location.href);
  if (page.searchParams.get("test") === "1") adresse.searchParams.set("test", "1");

  let disponible = false;
  let vipOr = false;
  let vipStripe = false;
  let connecte = false;
  let enCours = false;
  let achatEnOr = null;

  function actualiserBoutons() {
    selecteur.disabled = enCours;
    for (const bouton of boutons) {
      if (bouton.id === "portail-vip") {
        bouton.disabled = enCours || !connecte || !vipStripe;
        continue;
      }
      const actif = bouton.dataset.pack ? disponible : bouton.dataset.vipOr ? vipOr : vipStripe;
      bouton.disabled = enCours || !actif || !selecteur.value;
    }
  }

  async function ouvrir(bouton) {
    if (bouton.disabled) return;
    const estPortail = bouton.id === "portail-vip";
    const site = new URL(adresse);
    const estVipOr = Boolean(bouton.dataset.vipOr);
    const texte = bouton.dataset.pack ? statut : statutVip;
    const corps = { personnage: selecteur.value };
    if (estPortail) {
      site.pathname += "/portail";
    } else if (estVipOr) {
      site.pathname += "/vip-or";
      corps.jours = bouton.dataset.vipOr;
      const choixAchat = `${corps.personnage}:${corps.jours}`;
      if (achatEnOr?.choix !== choixAchat) {
        if (!window.confirm(`Confirmer pour ce personnage : ${bouton.textContent.trim()} ?`)) return;
        achatEnOr = { choix: choixAchat, requete: crypto.randomUUID() };
      }
      corps.requete = achatEnOr.requete;
    } else if (bouton.dataset.vipEur) {
      site.pathname += "/vip";
      corps.jours = bouton.dataset.vipEur;
    } else {
      corps.pack = bouton.dataset.pack;
    }
    enCours = true;
    actualiserBoutons();
    texte.textContent = estVipOr ? "Validation de l’achat…" : "Ouverture de Stripe…";
    try {
      const session = await V.session();
      if (!session) throw new Error("Reconnecte-toi pour acheter de l’or.");
      const reponse = await fetch(site, {
        method: "POST",
        headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
        body: JSON.stringify(corps),
        signal: AbortSignal.timeout(15000),
      });
      const resultat = await reponse.json();
      if (!reponse.ok) {
        if (estVipOr && reponse.status < 500) achatEnOr = null;
        texte.textContent = resultat.erreur ?? "Le paiement est momentanément indisponible.";
      } else if (estVipOr && resultat.ok === true) {
        achatEnOr = null;
        texte.textContent = "Achat confirmé. Les jours de VIP seront appliqués dans le jeu.";
      } else {
        const destination = new URL(resultat.url);
        if (!["https://checkout.stripe.com", "https://billing.stripe.com"].includes(destination.origin)) {
          throw new Error("URL Stripe invalide");
        }
        location.assign(destination.href);
        return;
      }
    } catch {
      texte.textContent = "Impossible de poursuivre. Vérifie ta connexion et réessaie.";
    }
    enCours = false;
    actualiserBoutons();
  }

  selecteur.addEventListener("change", actualiserBoutons);
  for (const bouton of boutons) bouton.addEventListener("click", () => void ouvrir(bouton));
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) {
      enCours = false;
      actualiserBoutons();
    }
  });

  async function preparer() {
    const retour = page.searchParams.get("paiement");
    const messages = {
      retour: "De retour de Stripe. L’or sera crédité après confirmation du paiement.",
      "retour-test": "De retour d’un essai Stripe. Cet essai ne crédite pas d’or en jeu.",
      "retour-vip": "De retour de Stripe. Ton VIP sera appliqué dans le jeu après confirmation du paiement.",
      "retour-vip-test": "De retour d’un essai Stripe. Cet essai n’active pas de VIP en jeu.",
      annule: "Le paiement a été annulé.",
    };
    const message = Object.hasOwn(messages, retour) ? messages[retour] : "";
    const texteRetour = retour?.startsWith("retour-vip") ? statutVip : statut;
    if (message) texteRetour.textContent = message;
    try {
      const session = await V.session();
      const reponse = await fetch(adresse, {
        headers: session && adresse.searchParams.has("test")
          ? { Authorization: `Bearer ${session.access_token}` }
          : {},
        signal: AbortSignal.timeout(10000),
      });
      if (!reponse.ok) return;
      const config = await reponse.json();
      const mode = config.mode;
      disponible = mode === "live" || mode === "test";
      vipOr = config.vipOr === true;
      vipStripe = config.vip === true;
      if (!disponible && !vipOr) return;
      if (!session) {
        if (!message) statut.textContent = "";
        connexion.hidden = false;
        return;
      }
      connecte = true;
      const resultats = await V.db().from("characters").select("id,name")
        .eq("account_id", session.user.id).eq("verified", true).order("slot");
      if (resultats.error) throw resultats.error;
      if (!resultats.data.length) {
        statut.textContent = "Connecte-toi au jeu avec un personnage avant d’acheter.";
        actualiserBoutons();
        return;
      }
      selecteur.add(new Option("Sélectionne un personnage", ""));
      for (const personnage of resultats.data) selecteur.add(new Option(personnage.name, personnage.id));
      if (resultats.data.length === 1) selecteur.selectedIndex = 1;
      choix.hidden = false;
      if (!message && disponible) statut.textContent = mode === "test" ? "Mode test Stripe. Aucun paiement réel." : "";
      actualiserBoutons();
    } catch {
      if (!message) statut.textContent = "Les achats sont momentanément indisponibles.";
    }
  }
  void preparer();
})();
