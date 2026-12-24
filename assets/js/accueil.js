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
    // la nouvelle principale est la dernière version publiée ; ce qui arrive a sa propre section plus haut
    const notes = d.notes.filter((n) => !n.aVenir);
    const derniere = notes[0];
    if (derniere) {
      V.$("#nouvelle-titre").textContent = derniere.titre;
      V.$("#nouvelle-resume").textContent = derniere.resume;
    }
    notes.slice(1, 5).forEach((n) => {
      zone.append(V.el("li", null,
        V.el("a", { href: "mises-a-jour.html#" + ancre(n.version), texte: n.titre }),
        V.el("span", { texte: "Version " + n.version + ", " + V.date(n.date) })));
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
