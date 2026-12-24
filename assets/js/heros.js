/* Vaelmyr Online : page des héros (choix d'une arme, affichage de ses compétences) */
(function () {
  "use strict";
  const V = window.V;
  const ARMES = window.VAELMYR_ARMES || {};
  const TOUCHES = ["Touche A", "Touche Z", "Touche E", "Ultime, clic droit"];

  function ligne(role, c) {
    return V.el("div", null, V.el("dt", null, V.el("span", { texte: role }), c[0]), V.el("dd", { texte: c[1] }));
  }

  function montrer(bouton) {
    const a = ARMES[bouton.dataset.arme];
    const fiche = bouton.closest(".fiche");
    if (!a || !fiche) return;
    V.$$("[data-arme]", fiche).forEach((b) => b.setAttribute("aria-pressed", String(b === bouton)));
    V.vider(V.$("[data-detail]", fiche)).append(
      V.el("h3", { texte: a[0] }),
      V.el("p", { texte: a[2] }),
      V.el("dl", { class: "competences" },
        ligne("Passif", a[3]), ligne("Attaque de base", a[4]), a[5].map((c, i) => ligne(TOUCHES[i], c))));
  }

  V.$$(".fiche").forEach((f) => {
    const premier = V.$("[data-arme]", f);
    if (premier) montrer(premier);
    f.addEventListener("click", (e) => {
      const b = e.target.closest("[data-arme]");
      if (b) montrer(b);
    });
  });

  // Le détail des armes change la hauteur de la page : on revient au héros demandé dans l'adresse
  if (location.hash.length > 1) {
    const cible = document.getElementById(location.hash.slice(1));
    if (cible) cible.scrollIntoView({ behavior: "instant" });
  }
})();
