/* Habit de Noël : du 1er décembre au 5 janvier, comme la neige de la ville du jeu. Il s'enlève tout seul le 6 janvier. */
(function () {
  const j = new Date(), mois = j.getMonth(), jour = j.getDate();
  if (mois === 11 || (mois === 0 && jour < 6)) document.documentElement.classList.add("noel");
})();
/* Réglages du site gardés sur l'appareil : curseur, langue, animations, taille du texte. Le panneau est dans commun.js. */
(function () {
  "use strict";
  const CHOIX = { curseur: ["acier", "feu", "givre", "ordinateur"], taille: ["normale", "grande"], langue: ["fr", "en"], animations: ["oui", "non"], texte: ["normal", "grand"] };
  const CLE = "vaelmyr-reglages", racine = document.documentElement, reglages = {};
  let lu = null;
  try { lu = JSON.parse(localStorage.getItem(CLE) || "null"); } catch (e) { /* stockage indisponible */ }
  const dossier = document.currentScript.src.replace(/[^/]*$/, ""), version = document.currentScript.src.split("?")[1] || "";
  function appliquer() {
    Object.keys(CHOIX).forEach((k) => { racine.setAttribute("data-" + k, reglages[k]); });
    racine.lang = reglages.langue;
  }
  Object.keys(CHOIX).forEach((k) => { reglages[k] = lu && CHOIX[k].indexOf(lu[k]) >= 0 ? lu[k] : CHOIX[k][0]; });
  appliquer();
  window.VAELMYR_REGLAGES = {
    valeurs: reglages,
    changer: function (k, v) {
      if (!CHOIX[k] || CHOIX[k].indexOf(v) < 0) return;
      reglages[k] = v;
      try { localStorage.setItem(CLE, JSON.stringify(reglages)); } catch (e) { /* le choix vaut pour cette page */ }
      appliquer();
    },
    remettre: function () {
      try { localStorage.removeItem(CLE); } catch (e) { /* rien à effacer */ }
      Object.keys(CHOIX).forEach((k) => { reglages[k] = CHOIX[k][0]; });
      appliquer();
    }
  };
  if (reglages.langue === "en") {
    racine.classList.add("traduction"); // la page se montre une fois traduite
    setTimeout(() => racine.classList.remove("traduction"), 2500);
    const s = document.createElement("script");
    s.src = dossier + "anglais.js" + (version ? "?" + version : "");
    s.onerror = () => racine.classList.remove("traduction");
    document.head.append(s);
  }
})();
