# Ferdinand Logistique

Site public de présentation des véhicules, pièces automobiles et services logistiques de Ferdinand Logistique.

## Déploiement sur Vercel

Importer le dépôt GitHub `donaldtakou/ferdinand` dans Vercel et lancer le déploiement sans ajouter de variable d’environnement. Vercel utilise Node.js 24 et le fichier `vercel.json` route les pages vers le serveur du site.

Le site public et le catalogue sont générés à partir des fichiers du dépôt. L’administration, les connexions et les API d’administration ont été supprimées.

## Limites de cette version

Vercel n’assure pas la persistance des fichiers locaux d’une fonction. Le formulaire de devis est donc désactivé sur Vercel plutôt que de confirmer à tort l’enregistrement d’une demande. La newsletter et les notifications e-mail ne sont pas activées. Pour rétablir ces fonctions, il faudra choisir un service de stockage persistant et un service d’e-mail.

En local, lancer `npm start` puis ouvrir `http://localhost:3000`. `npm run build` vérifie la syntaxe des points d’entrée JavaScript et `npm test` lance les tests.
