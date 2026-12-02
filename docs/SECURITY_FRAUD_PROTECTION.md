# Sécurité et anti-fraude Studify — socle initial

## Contrôles déjà présents dans l'application
- Mots de passe hachés avec Argon2id.
- Sessions par cookies HTTP-only, access token court et refresh token aléatoire stocké sous forme hachée.
- Vérification du rôle depuis la base de données à chaque requête authentifiée.
- Contrôle d'origine/CSRF sur les mutations navigateur et CORS limité au frontend configuré.
- Limitation des requêtes et limitation spécifique des tentatives de connexion.
- Validation des entrées avec Zod, contrôles de permissions par route et en-têtes HTTP défensifs.
- Justificatifs vendeur conservés dans un bucket privé et non exposés par les fichiers statiques.
- Webhooks SasPay protégés par signature HMAC, anti-rejeu et traitement idempotent.

## Nouveau socle de surveillance
- La table security_events conserve les événements de sécurité et leur score de risque.
- Les adresses IP et e-mails sont hachés avant stockage ; ils ne sont pas conservés en clair dans ce journal.
- Les connexions réussies sont journalisées ; les échecs sont corrélés par empreinte IP/e-mail sur 15 minutes.
- À partir de 5 échecs rapprochés, l'événement est classé HIGH ; à partir de 10, CRITICAL.
- L'API d'administration expose GET /v1/admin/security/events et PATCH /v1/admin/security/events/:id.
- Les décisions de revue sont inscrites dans le journal d'audit administratif existant.

## Limites importantes
Ce premier socle ne constitue pas encore un système anti-fraude complet. Il ne bloque pas automatiquement un compte à partir d'un score, ne confirme pas l'identité d'un vendeur et ne détecte pas encore les collusions acheteur/vendeur, les commandes anormales ou les remboursements abusifs. Un score de risque est un signal de triage, pas une preuve de fraude.

## Prochaines couches à implémenter
1. Détection des anomalies de commande, de stock, de billetterie et de paiement.
2. Vérification de l'état réel des transactions auprès de SasPay avant toute action sensible ; jamais se fier au retour navigateur.
3. Protection renforcée des comptes administrateurs (MFA obligatoire, sessions révocables et alertes).
4. Interface d'administration dédiée : alertes prioritaires, historique, filtres et procédure de traitement.
5. Contrôles de sécurité automatisés en CI, audit des dépendances, sauvegardes et exercices de restauration.

## Déploiement
Appliquer la migration Prisma 20261203010000_security_events avant de déployer la version API qui utilise security_events. Aucune donnée secrète ne doit être ajoutée au dépôt. Les logs de sécurité doivent être consultés uniquement par les administrateurs autorisés.
