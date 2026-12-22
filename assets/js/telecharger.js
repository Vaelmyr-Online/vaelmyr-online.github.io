/* Vaelmyr Online : page de téléchargement (liens, taille, empreinte SHA-256, plateforme de l'appareil) */
(function () {
  "use strict";
  const V = window.V;
  const d = window.VAELMYR_DONNEES;
  if (!d || !d.telechargements) return;

  // Seuls des liens https:// complets ou des fichiers du dossier « telechargements » du site sont acceptés
  const lienSur = (u) => typeof u === "string" && (/^https:\/\/[^\s"'<>]+$/i.test(u) || /^telechargements\/[A-Za-z0-9._-]+$/.test(u));

  V.$$("[data-telechargement]").forEach((a) => {
    const cle = a.dataset.telechargement;
    const info = d.telechargements[cle] || {};
    const texte = V.$("span", a);
    if (lienSur(info.url)) {
      a.href = info.url;
      a.removeAttribute("aria-disabled");
      if (cle === "iphone") { a.target = "_blank"; a.rel = "noopener"; }
      else if (info.fichier) a.setAttribute("download", info.fichier);
    } else {
      a.removeAttribute("href");
      a.setAttribute("aria-disabled", "true");
      a.setAttribute("role", "link");
      if (texte) texte.textContent += " · bientôt";
    }
  });

  // Nom du fichier, taille et empreinte sous chaque carte
  const LIGNES = { windows: ["windows", "windowsPortable"], android: ["android"] };
  Object.keys(LIGNES).forEach((cle) => {
    const zone = V.$('[data-infos="' + cle + '"]');
    if (!zone) return;
    LIGNES[cle].forEach((k) => {
      const info = d.telechargements[k];
      if (!info || !lienSur(info.url)) return;
      zone.append(V.el("div", { texte: (info.fichier || "") + (info.taille ? " · " + info.taille : "") }));
      if (/^[0-9a-f]{64}$/i.test(info.sha256 || "")) {
        const empreinte = info.sha256.toLowerCase();
        const bouton = V.el("button", { type: "button", texte: "Copier" });
        bouton.addEventListener("click", async () => {
          try { await navigator.clipboard.writeText(empreinte); bouton.textContent = "Copiée"; }
          catch (e) { bouton.textContent = "Copie impossible"; }
        });
        zone.append(V.el("div", { class: "empreinte" }, V.el("code", { texte: "SHA-256 " + empreinte }), bouton));
      }
    });
  });

  // Met en avant la carte de l'appareil utilisé
  const ua = navigator.userAgent || "";
  let ici = "windows";
  if (/android/i.test(ua)) ici = "android";
  else if (/iphone|ipad|ipod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) ici = "iphone";
  const carte = V.$("#plateforme-" + ici);
  if (carte) {
    carte.classList.add("carte-mise-en-avant");
    carte.prepend(V.el("span", { class: "recommande", texte: "Ton appareil" }));
  }
})();
