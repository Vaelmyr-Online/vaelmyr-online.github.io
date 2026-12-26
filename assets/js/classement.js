/* Vaelmyr Online : classement des héros par Rang de Pouvoir (lecture publique, fonction classement_rp) */
(function () {
  "use strict";
  const V = window.V;
  const $ = V.$;
  let db = null;
  try { db = V.db(); } catch (e) { db = null; }
  let heros = "", jeton = 0;

  function ligne(l, moi) {
    const rang = Number(l.rang);
    return V.el("tr", { class: moi ? "moi" : null },
      V.el("td", null, V.el("div", { class: "annonce-objet" },
        V.el("strong", { class: "rang" + (rang <= 3 ? " rang-" + rang : ""), texte: V.nombre(rang) }),
        V.HEROS[l.heros] ? V.el("img", { class: "rang-portrait", src: "assets/img/heros/" + l.heros + "-tete.webp", alt: "", width: 44, height: 44, loading: "lazy" }) : null,
        V.el("strong", null, V.el("span", { "data-francais": "", texte: l.nom }), moi ? V.el("span", { texte: " (toi)" }) : null))),
      V.el("td", { class: "num", "data-libelle": "Niveau", texte: V.nombre(l.niveau) }),
      V.el("td", { class: "num", "data-libelle": "RP" }, V.el("strong", { class: "rp", texte: V.nombre(l.rp) })),
      V.el("td", { "data-libelle": "Classe", texte: V.HEROS[l.heros] ? V.HEROS[l.heros].nom : l.heros }),
      V.el("td", { "data-libelle": "Guilde" }, V.el("span", { "data-francais": "", texte: l.guilde || "—" })));
  }

  async function charger() {
    const n = ++jeton;
    if (!db) { $("#c-etat").textContent = "Le classement est indisponible pour le moment."; return; }
    const session = await V.session().catch(() => null);
    const params = heros ? { p_heros: heros } : {};
    const [r, m] = await Promise.all([db.rpc("classement_rp", params), session ? db.rpc("mon_classement", params) : Promise.resolve({ data: [] })]);
    if (n !== jeton) return;
    const corps = V.vider($("#c-lignes"));
    if (r.error) { $("#c-table").hidden = true; $("#c-etat").textContent = V.messageErreur(r.error); return; }
    const miens = m.data || [], noms = new Set(miens.map((x) => x.nom));
    r.data.forEach((l) => corps.append(ligne(l, noms.has(l.nom))));
    miens.filter((x) => !r.data.some((l) => l.nom === x.nom)).forEach((l) => corps.append(ligne(l, true)));
    $("#c-table").hidden = !r.data.length;
    $("#c-etat").textContent = r.data.length ? "" : "Personne n'est encore classé : les premiers héros entreront au classement en jouant connectés à leur compte.";
  }

  $("#c-heros").addEventListener("click", (e) => {
    const b = e.target.closest("[data-heros]");
    if (!b) return;
    V.$$("[data-heros]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    heros = b.dataset.heros;
    charger();
  });
  charger();
  if (db) V.session().then(async (s) => {
    if (!s) return;
    const p = await db.from("profiles").select("pseudo").eq("id", s.user.id).maybeSingle();
    if (p.data) V.majBoutonCompte(p.data.pseudo);
  }).catch(() => null);
})();
