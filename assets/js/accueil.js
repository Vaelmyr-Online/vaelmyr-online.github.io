/* Vaelmyr Online : page d'accueil (dernières nouvelles, visionneuse des captures) */
(function () {
  "use strict";
  const V = window.V;

  function ancre(version) {
    return "v" + String(version).replace(/[^0-9a-z]/gi, "-");
  }

  function nouvelles() {
    const zone = V.$("#nouvelles");
    const d = window.VAELMYR_DONNEES;
    if (!zone || !d || !Array.isArray(d.notes)) return;
    d.notes.slice(0, 3).forEach((n) => {
      zone.append(V.el("article", { class: "carte carte-image nouvelle" },
        n.image ? V.el("img", { src: n.image, alt: "", width: 480, height: 270, loading: "lazy" }) : null,
        V.el("div", { class: "carte-corps nouvelle" },
          V.el("span", { class: "version", texte: "Version " + n.version }),
          V.el("h3", { texte: n.titre }),
          V.el("time", { datetime: n.date, texte: V.date(n.date) }),
          V.el("p", { texte: n.resume }),
          V.el("a", { href: "mises-a-jour.html#" + ancre(n.version), texte: "Lire les notes de version" }))));
    });
  }

  function visionneuse() {
    const dlg = V.$("#visionneuse");
    const galerie = V.$("#galerie");
    if (!dlg || !galerie || typeof dlg.showModal !== "function") return;
    const img = V.$("img", dlg);
    const legende = V.$("#visionneuse-legende");
    galerie.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-grand]");
      if (!b) return;
      img.src = b.dataset.grand;
      img.alt = b.dataset.legende || "";
      legende.textContent = b.dataset.legende || "";
      dlg.showModal();
    });
    V.$("#visionneuse-fermer").addEventListener("click", () => dlg.close());
    // un clic hors de l'image ferme aussi
    dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
  }

  nouvelles();
  visionneuse();
})();
