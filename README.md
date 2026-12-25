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

La fonction Supabase `boutique-paiements` ouvre Stripe Checkout pour le personnage sélectionné. Elle vérifie la session Supabase et la signature des événements reçus sur `/functions/v1/boutique-paiements/webhook`. Abonne le webhook à `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `invoice.paid`, `customer.subscription.created`, `customer.subscription.updated` et `customer.subscription.deleted`.

Configure les secrets dans Supabase Edge Functions pour le même environnement Stripe.

- `BOUTIQUE_STRIPE_MODE` vaut `test` ou `live`.
- `BOUTIQUE_STRIPE_KEY` contient la clé serveur Stripe. Avec une clé restreinte, il faut la lecture des tarifs, des factures et des abonnements, la lecture et l’écriture des clients et des sessions Checkout, ainsi que l’écriture des sessions du portail client.
- `BOUTIQUE_STRIPE_WEBHOOK_SECRET` contient le secret de signature du webhook.
- `BOUTIQUE_STRIPE_PRICE_600`, `BOUTIQUE_STRIPE_PRICE_1275`, `BOUTIQUE_STRIPE_PRICE_2625`, `BOUTIQUE_STRIPE_PRICE_6900` et `BOUTIQUE_STRIPE_PRICE_14250` contiennent les identifiants des tarifs ponctuels en euros, taxes incluses.
- `BOUTIQUE_STRIPE_VIP_7`, `BOUTIQUE_STRIPE_VIP_30` et `BOUTIQUE_STRIPE_VIP_90` contiennent les tarifs récurrents en euros, taxes incluses, aux intervalles d’une semaine, de 30 jours et de 90 jours.
- `BOUTIQUE_VIP_OR` vaut `on` pour ouvrir les achats de VIP avec l’or du jeu.
- `BOUTIQUE_STRIPE_VIP_LIVE` vaut `on` pour ouvrir les abonnements VIP réels après vérification du webhook et du portail de résiliation.
- `BOUTIQUE_STRIPE_AUTOMATIC_TAX` vaut `on` si Stripe Tax a été configuré pour le compte et doit calculer les taxes au règlement.

Le serveur bloque les achats en euros tant que les secrets Stripe manquent. En mode test, `boutique.html?test=1` ouvre les paiements Stripe aux administrateurs et les paiements de test ne livrent ni or ni VIP. Le VIP en or a son propre réglage et débite le solde de jeu quand il est activé. Configure la résiliation en fin de période dans Stripe et publie les conditions de vente et la procédure de remboursement avant le passage en mode réel.
