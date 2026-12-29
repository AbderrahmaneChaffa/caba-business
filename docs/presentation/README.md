# Dossier de présentation

Tout ce qu'il faut pour montrer Caba Business et Caba Market. **L'entreprise, les personnes, les prix et les chiffres sont fictifs**, dans chaque document, capture et vidéo.

| Document | Pour | Contenu |
|---|---|---|
| [caba-business.html](caba-business.html) | Un partenaire, un client, un investisseur | La présentation en une page, images comprises. S'ouvre d'un double-clic, sans connexion |
| [PRESENTATION.md](PRESENTATION.md) | Les mêmes personnes | Le même propos, en texte à copier |
| [FONCTIONNALITES.md](FONCTIONNALITES.md) | Qui veut le détail | Chaque écran, ce qu'il permet, sa capture |
| [SCENARIOS.md](SCENARIOS.md) | Celui qui présente | Trois démonstrations de 5, 10 et 15 minutes, et les questions difficiles |
| [CHIFFRES_FICTIFS.md](CHIFFRES_FICTIFS.md) | Celui qui présente | Les chiffres de l'entreprise inventée, et ce qui est vrai |

`caba-business.html` respecte les règles techniques des Claude Artifacts : un seul fichier, aucune ressource extérieure. Une copie a été mise en ligne le 29 décembre 2026 sous forme d'Artifact **privé**, visible du seul propriétaire du projet, sans les vidéos. Refaire la page ici ne change pas cette copie.

## Captures

34 écrans, en trois formats :

- [captures/1920x1080/](captures/1920x1080/) : grand écran, projection ;
- [captures/1440x900/](captures/1440x900/) : ordinateur portable, documents ;
- [captures/390x844/](captures/390x844/) : téléphone.

Les noms sont les mêmes partout, de `01-connexion.png` à `34-admin-systeme.png`. Les adresses e-mail des comptes y sont masquées.

## Vidéos

Dans `videos/`, en MP4 (H.264), 1920 × 1080, sans son, avec des légendes.

| Fichier | Contenu | Durée | Poids |
|---|---|---:|---:|
| `01-presentation-generale.mp4` | Tableau de bord, voyages, coût de revient, stock, ventes, rapports, Caba Market | 0 min 58 | 3,9 Mo |
| `02-voyage-et-achat.mp4` | Créer un voyage à Istanbul, noter l'argent changé, commander, verser un acompte | 1 min 31 | 4,6 Mo |
| `03-depenses-et-cout-de-revient.mp4` | Ajouter le fret, le répartir au poids, voir le coût de chaque pièce changer | 0 min 51 | 3,8 Mo |
| `04-stock-et-ventes.mp4` | Vendre à crédit, voir le bénéfice, encaisser le reste, retrouver les sorties de stock | 1 min 09 | 3,8 Mo |
| `05-publication-d-un-produit.mp4` | Choisir un produit du catalogue, fixer son prix public, le voir sur Caba Market | 0 min 51 | 2,6 Mo |
| `06-parcours-d-achat.mp4` | Chercher, commander sans compte, puis accepter et livrer côté commerçant | 1 min 17 | 3,6 Mo |
| `07-administration.mp4` | Espaces, comptes, abonnements, paiements, Caba Market, journal, état du système | 0 min 44 | 2,7 Mo |

Les vidéos ne vont pas dans Git, à cause de leur poids. Elles sont sur cet ordinateur ; copiez le dossier pour les garder.

## Refaire ce dossier

Le site de démonstration doit tourner : voir [DEMONSTRATION.md](../DEMONSTRATION.md). Puis, dans Git Bash :

```bash
scripts/presentation.sh              # tout, une vingtaine de minutes
scripts/presentation.sh captures     # les captures seulement
scripts/presentation.sh videos       # les vidéos seulement
scripts/presentation.sh page         # la page HTML seulement
```

Laissez l'ordinateur tranquille pendant les vidéos : elles filment en temps réel. Le script remet ensuite les données de démonstration à zéro.
