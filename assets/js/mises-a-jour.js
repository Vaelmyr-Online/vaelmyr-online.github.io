/* Vaelmyr Online : notes de version (lues dans donnees.js) */
(function () {
  "use strict";
  const V = window.V;
  const zone = V.$("#notes");
  const d = window.VAELMYR_DONNEES;
  if (!zone || !d || !Array.isArray(d.notes)) return;

  d.notes.forEach((n, i) => {
    const id = "v" + String(n.version).replace(/[^0-9a-z]/gi, "-");
    const article = V.el("article", { class: "carte note" + (i === 0 ? " carte-mise-en-avant" : ""), id: id },
      V.el("div", { class: "note-entete" },
        V.el("h2", { texte: "Version " + n.version + " · " + n.titre }),
        V.el("time", { class: "meta", datetime: n.date, texte: V.date(n.date) }),
        i === 0 ? V.el("span", { class: "pastille pastille-teal", texte: "Dernière version" }) : null),
      V.el("p", { class: "meta", texte: n.resume }));
    (n.sections || []).forEach((s) => {
      article.append(
        V.el("h3", { texte: s.titre }),
        V.el("ul", null, (s.points || []).map((p) => V.el("li", { texte: p }))));
    });
    zone.append(article);
  });

  // Lien direct vers une version (mises-a-jour.html#v0-4-0)
  if (location.hash.length > 1) {
    const cible = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (cible) cible.scrollIntoView();
  }
})();
