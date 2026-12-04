# Immobile

Plateforme immobilière web pour le Bénin, pensée d'abord pour le mobile : mise en
relation entre personnes qui cherchent un bien à louer ou à acheter et
propriétaires, agents et agences. Le document de référence est le
`Cahier des charges – Plateforme immobilière du Bénin.pdf` à la racine.

## Démarrage

Prérequis : Node.js 22.22.0 ou plus récent, pnpm 9.15.9 et Docker (pour la base locale).

```bash
pnpm install                          # dépendances du monorepo
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
pnpm db:up                            # PostgreSQL 16 + PostGIS dans Docker
pnpm db:migrate                       # crée le schéma
pnpm db:seed                          # rôles, types de biens, équipements, paramètres, zones
pnpm db:seed:demo                     # facultatif : comptes et annonces de démonstration
pnpm map:download                     # facultatif : fond de carte du Bénin (quelques minutes)
pnpm dev                              # site sur :3000, API sur :4000
```

- Site : http://localhost:3001 (redirige vers `/fr` ou `/en` selon le navigateur).
- API : http://localhost:4000/api/v1/health, documentation OpenAPI à http://localhost:4000/api/docs.

## Commandes utiles

| Commande | Rôle |
| --- | --- |
| `pnpm dev`, `pnpm dev:web`, `pnpm dev:api` | Lancer les applications |
| `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` | Vérifications (les mêmes qu'en CI) |
| `pnpm db:up` / `pnpm db:down` | Démarrer / arrêter la base locale |
| `pnpm db:generate` | Générer une migration après modification du schéma |
| `pnpm db:migrate` | Appliquer les migrations |
| `pnpm db:seed` | (Re)charger les référentiels, sans doublon |
| `pnpm db:seed:demo` | Charger les données de démonstration : 14 comptes fictifs et 30 annonces avec photos (développement uniquement, sans doublon) |
| `pnpm db:seed:demo:reset` | Supprimer les données de démonstration |

### Carte

La carte utilise MapLibre et un fond OpenStreetMap du Bénin au format PMTiles, servi comme
un simple fichier statique : aucun compte, aucun coût par affichage. `pnpm map:download`
télécharge l'outil officiel `pmtiles`, extrait le Bénin du dernier build Protomaps et récupère
les polices des libellés dans `apps/web/public/map/` (non versionné). Sans ce fichier, le site
affiche « carte indisponible » et la liste des résultats reste utilisable.
`NEXT_PUBLIC_MAP_TILES_URL` permet de servir le fond de carte depuis un autre emplacement
(stockage objet en production).

### Données de démonstration

`pnpm db:seed:demo` crée des comptes fictifs en `@demo.immobile.bj`, tous avec le mot de passe
`demo-immobile-2026` (la liste s'affiche à la fin du script) :

- `client@…` : compte client simple ;
- `moderateur@…` et `admin@…` : accès à la file de modération ;
- 11 vendeurs (particuliers, agent, agence, promoteur), vérifiés ou non.

Les 30 annonces couvrent Cotonou, Abomey-Calavi, Sèmè-Podji, Porto-Novo et Parakou, à la location
et à la vente, avec tous les statuts utiles aux tests : publiées, sous offre, louée (visible 7 jours),
en attente de modération, refusée avec motif, brouillon. Les photos (apps/web/public/photos, Unsplash)
sont ré-encodées comme un envoi réel et rangées dans `apps/api/storage/`. Le script refuse de
s'exécuter avec `NODE_ENV=production`.

Les tests de l'API (`apps/api/test`) utilisent la base locale : lancez `pnpm db:up`,
`pnpm db:migrate` et `pnpm db:seed` avant `pnpm test`.

## Structure

```
apps/web         Site public Next.js 16 (App Router), FR/EN avec next-intl
  messages/      Fichiers de traduction fr.json et en.json
  i18n/          Routage par langue, chargement des traductions
  proxy.ts       Redirection vers la langue du navigateur
apps/api         API NestJS, préfixe /api/v1
  src/config     Variables d'environnement validées au démarrage (Zod)
  src/database   Schéma Drizzle (section 16), migrations, amorçage
  drizzle/       Migrations SQL versionnées
  test/          Tests de bout en bout et contraintes de la base
packages/shared  Constantes, paramètres par défaut et schémas Zod communs
```

## Choix techniques

- **Monolithe modulaire TypeScript** (D-05) : Next.js pour le site, NestJS pour l'API.
- **Validation Zod** partagée entre le site et l'API (`packages/shared`), via
  `ZodValidationPipe` côté API.
- **PostgreSQL 16 + PostGIS** avec **Drizzle ORM** : migrations SQL lisibles, types
  géographiques, index partiels. Les règles critiques sont imposées par la base
  (une seule annonce active par bien et par transaction, e-mail unique sans tenir
  compte de la casse, journal d'audit en ajout seul, etc.).
- **Sécurité de base** : en-têtes helmet, limitation de débit globale, TypeScript strict.
- **Internationalisation** : URL préfixées `/fr` et `/en`, balises hreflang, textes
  dans `apps/web/messages`. Ajouter une langue = ajouter un fichier de traduction et
  l'entrée dans `LOCALES` (`packages/shared`).

À savoir : drizzle-kit 0.31 met le type `geography(...)` entre guillemets dans les
migrations générées. Après `pnpm db:generate`, retirez ces guillemets dans le fichier
SQL produit si une colonne géographique a été ajoutée.

## État d'avancement

Le site propose un parcours de consultation et de recherche sur des **données
fictives** (`apps/web/lib/demo-listings.ts`) : aucune annonce réelle n'est publiée.
Le schéma complet de la base est en place, mais l'API n'expose encore que la santé
du service et la recherche de zones. Les prochains incréments : comptes (M1),
publication d'annonces (M5), puis le reste du MVP.

Principes repris du cahier des charges : mise en relation uniquement (pas de
paiement), priorité à la confiance (vérification, modération, coordonnées masquées),
lancement sur Cotonou, Abomey-Calavi, Porto-Novo, Sèmè-Podji puis Parakou, PWA
mobile-first, prix en FCFA. Les décisions A-01 et A-03 à A-08 ainsi que les questions
juridiques restent à confirmer avant la mise en production.
