# Configuration SasPay — Studify

## Variables serveur (Render uniquement)

Ajouter les variables suivantes au service API Render :

- `SASPAY_BASE_URL=https://sandbox-api.saspay.me`
- `SASPAY_API_KEY=<clé API SasPay avec scope PAYIN ou BOTH>`
- `SASPAY_WEBHOOK_SECRET=<secret de signature du webhook>`

Ne jamais placer ces valeurs dans les variables `VITE_*` du frontend ni dans le dépôt Git.

Le code utilise le bac à sable par défaut. N'utiliser l'hôte de production `https://api.saspay.me` qu'après validation du compte marchand, réception des identifiants live et tests contrôlés. La clé API doit être autorisée à initier des paiements entrants (PAYIN ou BOTH).

## Webhook à créer dans le tableau de bord SasPay

URL :

`https://twoie-market-api-il32.onrender.com/webhooks/saspay`

Abonner le webhook aux événements :

- `transaction.created`
- `transaction.success`
- `transaction.failed`
- `transaction.cancelled`

Copier le secret de signature affiché lors de la création ou de la rotation du webhook dans `SASPAY_WEBHOOK_SECRET`. Le secret n'est pas récupérable en clair ensuite.

Le serveur vérifie la signature HMAC-SHA256 sur `timestamp.rawBody`, refuse les horodatages de plus de cinq minutes et rend le traitement idempotent par transaction/événement.

## Flux intégrés

### Abonnement vendeur

- Montant actuel : 500 FCFA par mois.
- Le vendeur ouvre une session de paiement SasPay.
- L'abonnement est prolongé d'un mois uniquement après réception et vérification du webhook `transaction.success`.
- Un paiement échoué ou annulé ne prolonge pas l'abonnement.

**Limite importante :** l'API publique SasPay consultée documente le checkout et les webhooks, mais ne fournit pas d'endpoint public documenté permettant de débiter automatiquement un moyen de paiement enregistré à chaque échéance. Le renouvellement de la période est automatisé après paiement, mais le vendeur doit encore initier/autoriser son paiement à chaque échéance. Ne pas présenter cela comme un prélèvement automatique sans mandat ou fonctionnalité récurrente confirmée par SasPay.

### Commandes classiques des boutiques

- L'administrateur active ou désactive le paiement SasPay obligatoire dans « Paiement boutiques », boutique par boutique.
- Le paramètre s'applique aux nouvelles commandes uniquement ; les commandes historiques gardent leur statut de paiement.
- Si plusieurs boutiques sont présentes dans un même panier, elles doivent toutes avoir le même mode de paiement. Les paniers mixtes sont refusés afin d'éviter de faire payer en ligne une boutique configurée pour le règlement à la remise.
- Le serveur calcule le montant à partir des articles et frais enregistrés, puis crée une session SasPay avec le groupe de commande comme référence métier.
- Les vendeurs ne voient pas les commandes prépayées et ne peuvent pas les traiter tant que le webhook signé n'a pas confirmé le paiement.
- Un échec ou une annulation confirmés libèrent les stocks réservés. Une création de session dont la réponse est incertaine conserve la réservation : ne pas relancer aveuglément une deuxième session.
- Si la création de session réussit chez SasPay mais que l'enregistrement local échoue, la commande reste en attente de rapprochement. Le statut doit être vérifié dans le tableau de bord SasPay avant toute correction manuelle ; ne jamais marquer une commande comme payée sans preuve fournisseur.

### Tickets d'événement

- 1 lot = 200 tickets.
- Prix d'achat = 100 FCFA par lot.
- Le représentant choisit le prix de revente de chaque catégorie de billets lors de la création de l'événement.
- Le stock n'est crédité qu'après confirmation SasPay.
- Une vente de billet payant réserve le stock disponible ; le QR code n'est créé qu'après confirmation du paiement de l'acheteur.
- En cas d'échec ou d'annulation, le stock réservé est restitué.

Le schéma public de l'endpoint de checkout ne précise pas de montant minimum, même si la grille tarifaire générale SasPay commence à 200 FCFA. Le code autorise donc l'achat d'un lot à 100 FCFA ; ce montant doit être vérifié avec une clé sandbox avant la mise en production. Si SasPay refuse 100 FCFA sur le checkout hébergé, il faudra imposer deux lots minimum (400 tickets, 200 FCFA).

## Avant activation en production

1. Faire valider le compte marchand Studify par SasPay et activer les paiements Burkina Faso (Orange Money / Moov Money).
2. Obtenir une clé API PAYIN/BOTH et créer le webhook ci-dessus.
3. Configurer les trois variables dans Render, jamais dans Netlify.
4. Déployer l'API et appliquer la migration Prisma.
5. Effectuer un test sandbox complet pour abonnement, achat de lots, vente d'un billet, échec, annulation et webhook dupliqué.
6. Basculer vers les identifiants et l'endpoint live après confirmation du prestataire.

Aucun paiement réel ne doit être lancé pendant les tests.
