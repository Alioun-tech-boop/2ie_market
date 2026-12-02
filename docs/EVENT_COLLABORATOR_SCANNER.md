# Accès collaborateur au contrôle des billets

## Fonctionnement

Après confirmation du paiement d'au moins un lot de tickets pour un événement, le représentant peut créer un accès partagé depuis la fiche de l'événement.

L'accès comprend :
- un lien secret propre à l'événement et au représentant ;
- un mot de passe généré aléatoirement, dont seul le hash Argon2 est conservé en base ;
- une expiration à la fin de l'événement (avec une marge de 12 heures) ;
- la possibilité de renouveler les identifiants ou de révoquer l'accès.

Les collaborateurs ouvrent le lien, saisissent le mot de passe et peuvent scanner les QR codes ou saisir une référence. Ils n'ont pas besoin de compte Studify. Chaque contrôle est associé à l'accès collaborateur et au libellé de l'équipe.

## Règle métier des scans répétés

Un billet dont le statut est `VALID` reste valide lors d'un nouveau scan. Le résultat `REPEATED` indique simplement qu'il a déjà été contrôlé ; il ne transforme pas le billet en billet refusé. Les billets annulés ou remboursés restent invalides.

## Déploiement

La migration Prisma `20261203050000_event_shared_scanner_access` crée la table des accès et ajoute les champs d'identification du collaborateur à l'historique des scans.

Le service API Render exécute `prisma migrate deploy` au démarrage. Vérifier le déploiement Render et la présence de la migration dans `_prisma_migrations` avant de considérer la fonctionnalité comme active en production.

## Vérifications fonctionnelles à effectuer

1. Un représentant sans lot payé ne peut pas créer d'accès.
2. Après paiement confirmé d'un lot, le représentant peut générer un lien et un mot de passe.
3. Un collaborateur peut ouvrir le scanner sans compte et saisir les identifiants.
4. Un billet valide retourne `VALID` au premier scan puis `REPEATED` aux scans suivants, avec `valid: true` dans les deux cas.
5. Un billet annulé/remboursé ou appartenant à un autre événement est refusé.
6. Le renouvellement invalide les anciens identifiants ; la révocation bloque immédiatement les scans.
