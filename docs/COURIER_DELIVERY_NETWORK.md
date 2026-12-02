# Réseau de livreurs Studify

## Fonctionnement
1. Au checkout, le client choisit le mode « Livraison par livreur » et renseigne la ville ainsi que le lieu précis de réception. Pour le parcours 2iE, la ville est déduite du site choisi (Kamboinsin ou Ouagadougou) ; les modes existants « Remise en main propre » et « Point de rendez-vous » restent inchangés.
2. Une commande choisissant ce mode est créée en attente de confirmation par le vendeur. Lorsqu'il la confirme, l'espace vendeur ouvre la liste des livreurs couvrant cette ville.
3. La liste affiche les jours et heures de service. Les livreurs hors service sont consultables mais ne peuvent pas être sélectionnés.
4. Le vendeur sélectionne un livreur ; Studify enregistre l'affectation et prépare une conversation WhatsApp avec les références de commande, la boutique, le contact vendeur, le client, son numéro, la ville, le lieu de réception et les articles.
5. Le client est informé au checkout que son nom, son téléphone et son lieu de réception seront transmis au livreur sélectionné. Le vendeur ouvre WhatsApp et envoie le message manuellement. WhatsApp exige cette action explicite ; Studify ne peut pas envoyer un message à la place de l'utilisateur via un simple lien wa.me.
6. Le tarif de livraison est convenu directement dans la conversation. Il n'est pas affiché, calculé, facturé ou encaissé par Studify.

## Administration
La section Administration > Livreurs permet de créer, modifier et désactiver un livreur :
- Nom complet
- Numéro WhatsApp au format international E.164
- Liste de villes de couverture (séparées par des virgules)
- Jours de service
- Heure de début et de fin (heure locale Burkina Faso)
- Notes internes facultatives

## Endpoints
- GET /v1/admin/couriers
- POST /v1/admin/couriers
- PATCH /v1/admin/couriers/:id
- DELETE /v1/admin/couriers/:id (désactivation logique)
- GET /v1/me/orders/:id/couriers
- POST /v1/me/orders/:id/courier

## Base de données
Migrations : 20261203020000_courier_network, 20261203030000_delivery_city, puis 20261203040000_courier_delivery_mode.
La table couriers conserve les profils et horaires. Les commandes conservent l'identifiant du livreur affecté et la date d'affectation. La ville de livraison est conservée dans le snapshot du groupe de commande.

## Règles
- Seul le vendeur propriétaire de la commande peut consulter et affecter un livreur.
- Les livreurs doivent être actifs, couvrir exactement la ville de la commande et être dans leur plage de service pour être sélectionnables.
- Le tarif négocié sur WhatsApp ne concerne que le nouveau mode COURIER_DELIVERY et n'est jamais ajouté au total Studify. Les anciens modes conservent leur comportement et leurs frais existants.
- La désactivation d'un livreur conserve son historique d'affectations.
