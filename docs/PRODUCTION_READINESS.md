# Studify — Préparation à la mise en production

État de contrôle : 30 novembre 2026. Branche de travail : `feat/studify-multi-etablissements`.

## État actuel

| Élément | État | Observation |
|---|---|---|
| Prévisualisation Netlify | Prête | Deploy Preview #5, commit `2e0a7204` |
| CI GitHub | Échec | Job `build` en échec sans étapes/logs exploitables remontés par l'API GitHub ; une relance a été demandée, à recontrôler |
| PR #5 | Ouverte, brouillon | Non fusionnée ; cible `main` |
| Supabase | Actif | Projet `xymeznrpfwcutjthresf`, région `eu-west-1` |
| Historique des migrations Supabase | Vide au contrôle | Aucune migration enregistrée ; aucune migration n'a été exécutée par cette préparation |
| Production | Non modifiée | Aucun déploiement de production ni fusion déclenché |

## Catalogue établissements

Voir [ESTABLISHMENT_CATALOG.md](./ESTABLISHMENT_CATALOG.md). Les migrations contiennent les 17 établissements publics issus de la carte universitaire 2025, les établissements privés documentés dans le rapport IPES 2025, et les corrections d'identité/complétude ajoutées le 30 novembre 2026. La présence dans le rapport 2025 ne constitue pas une garantie d'autorisation valable en 2026.

## Ordre recommandé avant ouverture

1. **Identifier la base réellement utilisée par l'API Render** et confirmer qu'il s'agit bien du projet Supabase attendu.
2. **Sauvegarder la base** et vérifier que la restauration est possible.
3. Faire une répétition sur une base de staging vide et une copie de données représentative ; vérifier toutes les migrations Prisma dans l'ordre et les données conservées.
4. Vérifier les variables d'environnement Render et Netlify sans exposer les secrets : URL de base, secrets JWT, origines CORS, domaine frontend, stockage des fichiers, limites d'upload, configuration WhatsApp et clés de services.
5. Exécuter les tests de build/typecheck API + frontend et les tests fonctionnels : inscription étudiant/non-étudiant, sélection d'établissement, comptes historiques 2iE, localisation 2iE, filtres de visibilité, commandes multi-vendeurs et frais de livraison, favoris, notifications, événements et billets.
6. Vérifier les règles de sécurité : cookies HTTPS/SameSite, rate limits, autorisations serveur, accès aux justificatifs privés, validation des uploads, CORS et en-têtes CSP.
7. Vérifier la disponibilité et les sauvegardes de la base, la santé API, les logs d'erreurs et les alertes.
8. Faire valider le catalogue privé par une source ministérielle à jour et contrôler les statuts des établissements.
9. Après validation des tests et sauvegarde, obtenir l'accord explicite pour les migrations, puis l'accord explicite pour fusionner la PR #5 et déclencher le déploiement.

## Inspection Render en lecture seule — 30 novembre 2026

- Espace confirmé : `My Workspace`.
- Service API : `2ie-market-api-il32`, service `srv-dc1o8kjl550s73f2ejlg`.
- Dépôt connecté : `Alioun-tech-boop/2ie_market`, branche `main`, auto-déploiement activé sur commit.
- Région : Frankfurt ; plan Free ; santé configurée sur `/health`.
- Build : `npm ci --include=dev && npm run prisma:generate && npm run build -w @2ie/api`.
- Démarrage : `npm run prisma:deploy && npm run start -w @2ie/api`.
- Dernier déploiement observé : commit `8a32d18306a0129ee5a35382c352d04477f92de7`, état `live`.
- Aucun PostgreSQL Render dédié à Studify n'apparaît dans cet espace ; le seul PostgreSQL Render listé est `credit-pme-db`, rattaché à l'autre projet Crédix.

**Limite de vérification :** les outils Render disponibles ne permettent pas de lire les valeurs ni la liste des variables d'environnement du service. La valeur de `DATABASE_URL` n'a donc pas pu être comparée au projet Supabase `xymeznrpfwcutjthresf`. Ne pas conclure que la base cible est confirmée avant vérification manuelle dans le dashboard Render. Aucune ressource Render n'a été modifiée.

## Point d'attention critique — démarrage API

Le script `prestart` de `apps/api/package.json` exécute actuellement `prisma migrate deploy` avant le démarrage. Un déploiement Render de cette version peut donc appliquer automatiquement toutes les migrations en attente. Ne pas déclencher le déploiement du backend avant d'avoir identifié la base cible, effectué la sauvegarde et validé les migrations.

## Décision de release

**NO-GO pour la production à ce stade.** La prévisualisation frontend est prête, mais la CI, la vérification administrative du catalogue privé, l'identification de la base Render et la répétition des migrations restent à valider. Aucun changement de production ne doit être fait avant ces contrôles et l'accord explicite du propriétaire.


## Notifications Push Web — ajout du 30 novembre 2026

- Service worker frontend : `apps/web/public/service-worker.js`.
- Manifest PWA : `apps/web/public/manifest.webmanifest`.
- API : abonnement/désabonnement par appareil, authentification par cookie, validation des endpoints Push et livraison VAPID chiffrée.
- Notifications de commandes et de renouvellement : diffusion SSE et Push depuis l'API.
- Migration Prisma ajoutée : `20261130050000_web_push_subscriptions`.
- Configuration détaillée : [WEB_PUSH_SETUP.md](./WEB_PUSH_SETUP.md).

**Non activé en production :** les variables `WEB_PUSH_PUBLIC_KEY`, `WEB_PUSH_PRIVATE_KEY` et `WEB_PUSH_SUBJECT` ne sont pas configurées/validées. La migration n'a pas été exécutée. Le système ne sera pleinement actif qu'après configuration VAPID sur Render, sauvegarde et répétition de migration, puis test sur appareil réel. Le son des notifications système dépend des réglages du téléphone/navigateur.
