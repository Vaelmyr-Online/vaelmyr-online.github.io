# Site de Vaelmyr Online

Le site officiel du jeu : https://vaelmyr-online.github.io/

© 2026 VAELOS. Tous droits réservés. Aucune réutilisation sans autorisation écrite.
Les polices Cinzel et Inter sont sous licence SIL Open Font License 1.1.

## Repères pour les mises à jour

- Notes de version, liens de téléchargement : `assets/js/donnees.js`.
- Armes et compétences affichées sur la page des héros : `assets/js/armes.js`.
- Noms et icônes actuels des objets que le serveur connaît sous un ancien nom : `assets/js/objets.js`.
- Images du jeu : `assets/img/jeu/`, héros : `assets/img/heros/`.

## Paiements de la boutique

La fonction Supabase `boutique-paiements` ouvre Stripe Checkout pour le personnage sélectionné. Elle vérifie la session Supabase elle-même et vérifie la signature de Stripe avant de traiter les événements reçus sur `/functions/v1/boutique-paiements/webhook`. Abonne ce webhook à `checkout.session.completed` et à `checkout.session.async_payment_succeeded`.

Configure les secrets dans Supabase Edge Functions pour le même environnement Stripe.

- `BOUTIQUE_STRIPE_MODE` vaut `test` ou `live`.
- `BOUTIQUE_STRIPE_KEY` contient la clé serveur Stripe. Avec une clé restreinte, il faut la lecture des tarifs ainsi que la lecture et l’écriture des sessions Checkout.
- `BOUTIQUE_STRIPE_WEBHOOK_SECRET` contient le secret de signature du webhook.
- `BOUTIQUE_STRIPE_PRICE_600`, `BOUTIQUE_STRIPE_PRICE_1275`, `BOUTIQUE_STRIPE_PRICE_2625`, `BOUTIQUE_STRIPE_PRICE_6900` et `BOUTIQUE_STRIPE_PRICE_14250` contiennent les identifiants des tarifs ponctuels en euros, taxes incluses.
- `BOUTIQUE_STRIPE_AUTOMATIC_TAX` vaut `on` si Stripe Tax a été configuré pour le compte et doit calculer les taxes au règlement.

Tant que le mode et les secrets requis sont absents, la boutique reste fermée. En mode test, `boutique.html?test=1` est réservée aux comptes administrateurs et ne modifie aucun solde d’or. Publie les conditions de vente et la procédure de remboursement avant de passer en mode réel.
