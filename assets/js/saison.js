/* Habit de Noël : du 1er décembre au 5 janvier, comme la neige de la ville du jeu. Il s'enlève tout seul le 6 janvier. */
(function () {
  const j = new Date(), mois = j.getMonth(), jour = j.getDate();
  if (mois === 11 || (mois === 0 && jour < 6)) document.documentElement.classList.add("noel");
})();
