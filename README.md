<<<<<<< HEAD
# Ferdinand Logistique Co., Ltd.

Site français de présentation des véhicules, pièces automobiles et services logistiques de Ferdinand Logistique. L’application utilise Node.js et SQLite ; elle doit être lancée comme un serveur web.

## Structure

- `src/` : serveur HTTP, rendu des pages, base SQLite et sécurité.
- `public/` : feuilles de style, JavaScript et favicon utilisés par le site actif.
- `public-site/` : ressources du site de référence, principalement les photos et médias importés.
- `legacy-static/` : anciennes pages statiques conservées pour référence. Elles ne sont pas servies par l’application.
- `seed/` : catalogue de référence importé dans une base neuve.
- `data/` : base SQLite persistante.
- `uploads/` : documents et images téléversés depuis l’administration.
- `bootstrap.mjs` : charge `.env` depuis le dossier du projet et démarre le serveur.
- `server.mjs` : point d’entrée conservé pour les hébergeurs et outils existants.

## Aperçu local

1. Installer Node.js 26 ou une version ultérieure compatible avec `node:sqlite`.
2. Copier `.env.example` vers `.env` et choisir une clé `ADMIN_SETUP_KEY` aléatoire d’au moins 32 caractères.
3. Lancer `npm start` depuis le dossier du projet.
4. Ouvrir `http://localhost:3000` pour le site et `/admin` pour initialiser l’administration.

Une base neuve importe 2 514 véhicules et 585 pièces. Les articles importés sont publiés et indiqués disponibles ; les 24 premiers véhicules sont mis à la une. Vérifier les stocks, prix, caractéristiques et photos avant d’exposer le site au public.

## Administration

L’administration gère les véhicules, pièces, documents, témoignages, FAQ, demandes de devis, abonnés et paramètres du site. Le premier compte se crée avec `ADMIN_SETUP_KEY`; aucun compte ni mot de passe n’est livré dans le dépôt. Une fois ce compte créé, la clé peut être retirée de l’environnement de production. Le serveur n’exige cette clé que tant qu’aucun administrateur n’existe.

Les listes administratives de véhicules et de pièces sont recherchées et paginées côté serveur. Les images téléversées depuis l’administration sont redimensionnées à 1 920 × 1 440 maximum et converties en WebP dans le navigateur. Le serveur accepte PNG, JPEG, WebP et PDF, avec une limite de taille.

Les demandes de devis sont enregistrées dans SQLite. Les alertes e-mail et l’inscription à la newsletter demandent une configuration Resend complète. Sans cette configuration, les demandes restent consultables dans l’administration, mais ne déclenchent pas d’e-mail.

## Configuration de production

Copier `.env.example` vers un fichier protégé ou injecter les variables dans l’hébergeur :

- `SITE_URL` : domaine canonique HTTPS, sans chemin ; il sert aux URL canoniques et au sitemap.
- `ADMIN_SETUP_KEY` : clé temporaire pour le premier compte administrateur. La retirer après la création du compte.
- `DATABASE_PATH` et `UPLOAD_DIR` : chemins vers des volumes persistants. Les chemins relatifs sont calculés depuis le dossier du projet.
- `TRUST_PROXY=true` uniquement si le serveur est derrière un proxy configuré pour transmettre correctement `X-Forwarded-For` et `X-Forwarded-Proto`.
- `RESEND_API_KEY`, `MAIL_FROM` et `ADMIN_NOTIFICATION_EMAIL` : nécessaires aux alertes de devis et aux confirmations de newsletter. Le domaine d’expédition doit être autorisé par Resend.
- `NODE_ENV=production` active les contrôles HTTPS et les cookies sécurisés.
- `MAINTENANCE_MODE=true` affiche la page de maintenance.

SQLite et les téléversements doivent être sauvegardés ensemble. Pour une copie cohérente pendant que le serveur tourne, utiliser l’API de sauvegarde SQLite ; une simple copie du fichier principal peut manquer des écritures encore présentes dans le journal WAL. L’architecture actuelle convient à une seule instance avec stockage persistant. Le déploiement multi-instance demande une base et un stockage partagés.

## SEO et pages produits

Les pages publiques ont des balises canoniques, Open Graph, Twitter Cards et données structurées. Les fiches véhicules et pièces ont chacune une URL dédiée et sont ajoutées au sitemap lorsqu’elles sont publiées et disponibles. Les pages légales restent `noindex` et sont omises du sitemap tant que les champs requis ne sont pas renseignés.

Pour Google Search Console, définir d’abord `SITE_URL` sur le domaine HTTPS définitif, vérifier la propriété du domaine, puis soumettre `/sitemap.xml`.

## Informations à confirmer avant publication

- Domaine HTTPS, e-mail de contact et adresse professionnelle.
- Exactitude des prix, disponibilités, caractéristiques et photos du catalogue importé.
- Informations officielles de l’entreprise, de l’hébergeur et documents de certification à jour.
- Modalités confirmées de paiement, transport, douane et livraison.
- Domaine d’expédition vérifié et paramètres Resend si les notifications e-mail et la newsletter sont souhaitées.

Les informations juridiques ne sont pas préremplies avec des suppositions. Faire valider les mentions légales, la politique de confidentialité et les conditions commerciales avant publication.

## Vérification

La suite existante se lance avec `npm test`. Elle couvre le serveur, l’administration, les parcours publics et l’import du catalogue.
=======
# ferdinand
Projet Ferdinand
>>>>>>> f72438449f658ee478258ab41cd74667330095ce
