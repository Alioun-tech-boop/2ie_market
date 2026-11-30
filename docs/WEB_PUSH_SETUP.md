# Notifications Push Web — configuration Studify

Le service worker `/service-worker.js` reçoit les messages Push et affiche les notifications système même lorsque l'onglet Studify n'est plus ouvert. Le navigateur et le système d'exploitation gèrent le son et les vibrations selon les réglages de l'appareil ; une page web ne peut pas imposer un son personnalisé lorsque l'application est fermée.

## Variables à configurer sur le service API Render

- `WEB_PUSH_PUBLIC_KEY` : clé publique VAPID encodée en Base64URL (65 octets non compressés).
- `WEB_PUSH_PRIVATE_KEY` : partie privée VAPID encodée en Base64URL.
- `WEB_PUSH_SUBJECT` : adresse de contact VAPID, une adresse de contact réelle, par exemple `mailto:contact@votre-domaine.bf`.

Générer une paire de clés avec Node.js (une seule fois, puis conserver les deux valeurs en lieu sûr) :

```bash
node --input-type=module -e "import { generateKeyPairSync } from 'node:crypto'; const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' }); const jwk = publicKey.export({ format: 'jwk' }); const priv = privateKey.export({ format: 'jwk' }); const raw = Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')]); console.log('WEB_PUSH_PUBLIC_KEY=' + raw.toString('base64url')); console.log('WEB_PUSH_PRIVATE_KEY=' + priv.d);"
```

Ne jamais publier la clé privée, ni l'ajouter au frontend, au dépôt Git ou à une variable `VITE_*`. La clé publique peut être exposée au navigateur via l'API authentifiée.

## Activation utilisateur

1. Déployer le frontend servi en HTTPS et le service API avec les trois variables VAPID.
2. Appliquer la migration Prisma `20261130050000_web_push_subscriptions` après sauvegarde et répétition sur une base de préproduction.
3. Se connecter à Studify, ouvrir la cloche de notifications et cliquer sur « Activer ».
4. Accepter la permission de notifications du navigateur.
5. Tester avec une nouvelle commande ou un changement de statut, puis fermer l'onglet pour vérifier la réception Push.

Sur Android, l'utilisateur doit autoriser les notifications pour le navigateur (ou l'application installée/PWA). Les réglages de son du téléphone contrôlent le son réel. iOS exige une version compatible et généralement l'installation de la web-app sur l'écran d'accueil pour les notifications Web Push.

## Architecture et sécurité

- Abonnements Push par utilisateur et par appareil, endpoint unique, clés chiffrées par le protocole Web Push.
- Les abonnements sont supprimés lorsqu'un fournisseur répond 404/410.
- Les endpoints sont limités aux fournisseurs Push connus pour éviter d'utiliser le serveur comme proxy SSRF.
- La déconnexion désabonne localement l'appareil pour éviter les alertes privées du compte précédent.
- Les clés VAPID restent exclusivement côté API.
- La migration est ajoutée au dépôt mais n'a pas été exécutée. Le `prestart` Render lance automatiquement `prisma migrate deploy` : ne pas redéployer l'API avant sauvegarde, répétition de migration et autorisation explicite.
