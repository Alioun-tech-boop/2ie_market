# Réseau de livreurs Studify

## Fonctionnement
1. Au checkout, le client choisit la livraison et renseigne la ville ainsi que le lieu précis de réception. Pour le parcours 2iE, la ville est déduite du site choisi (Kamboinsin ou Ouagadougou) ; le parcours 2iE existant reste inchangé.
2. Lorsqu'un vendeur confirme sa sous-commande, l'espace vendeur ouvre la liste des livreurs couvrant cette ville.
3. La liste affiche les jours et heures de service. Les livreurs hors service sont consultables mais ne peuvent pas être sélectionnés.
4. Le vendeur sélectionne un livreur ; Studify enregistre l'affectation et prépare une conversation WhatsApp avec les références de commande, la boutique, le contact vendeur, le client, son numéro, la ville, le lieu de réception et les articles.
5. Le vendeur ouvre WhatsApp et envoie le message manuellement. WhatsApp exige cette action explicite ; Studify ne peut pas envoyer un message à la place de l'utilisateur via un simple lien wa.me.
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
Migration : 20261203020000_courier_network, puis 20261203030000_delivery_city.
La table couriers conserve les profils et horaires. Les commandes conservent l'identifiant du livreur affecté et la date d'affectation. La ville de livraison est conservée dans le snapshot du groupe de commande.

## Règles
- Seul le vendeur propriétaire de la commande peut consulter et affecter un livreur.
- Les livreurs doivent être actifs, couvrir exactement la ville de la commande et être dans leur plage de service pour être sélectionnables.
- Les tarifs de livraison négociés sur WhatsApp ne sont jamais ajoutés au total de la commande Studify.
- La désactivation d'un livreur conserve son historique d'affectations.
