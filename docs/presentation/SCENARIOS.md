# Trois démonstrations prêtes à jouer

Pour la personne qui présente. Le site est `http://localhost:8080` ; les comptes se lisent comme indiqué dans [DEMONSTRATION.md](../DEMONSTRATION.md#les-comptes).

**La veille**

1. `SITE=demo scripts/deploy.sh status` : tous les services sont « healthy ».
2. `SITE=demo scripts/deploy.sh demo --reset` : les données reviennent à leur départ.
3. Se connecter une fois avec Owner Demo. Pour l'administration, préparer aussi SuperAdmin Demo et son code.

**Toujours dire d'emblée** que l'entreprise, les personnes et les chiffres sont fictifs. Ne jamais taper un mot de passe devant le public ou pendant un partage d'écran.

## 5 minutes : combien coûte vraiment une pièce ?

Pour un importateur. Compte : Owner Demo.

| Écran | À montrer | À dire |
|---|---|---|
| Voyages > *Yiwu et Guangzhou, grand réassort* | Le budget | « 3 050 000 dinars prévus, voici où ils sont partis. » |
| Même page, *Coût de revient* > Détail | Le set de cinq couteaux | « Acheté 1 162 dinars. Il en coûte 1 891 une fois sur l'étagère. » |
| Rentabilité > Prix de vente | Le prix conseillé | « Le prix part du coût réel, pas de l'intuition. » |
| Ventes > une vente | Le bénéfice | « Et voilà ce que cette vente a vraiment rapporté. » |

**Finir par une question** : « Pour votre dernier voyage, vous connaissez ce chiffre ? »

## 10 minutes : de la valise au client

Pour un commerçant qui veut vendre en ligne. Comptes : Owner Demo, puis une fenêtre privée sans compte.

1. **Boutique en ligne > Annonces > Nouvelle annonce** : choisir *Coussin décoratif*, donner un prix, mettre en ligne.
2. **Fenêtre privée, `/market`** : chercher « coussin ». L'annonce y est déjà.
3. Commander, sans compte. Nom fictif, téléphone `0550 00 40 01`.
4. **Retour au commerçant** : la commande attend. L'accepter, puis montrer la vente créée et le stock diminué.
5. **Fenêtre privée** : le client voit que sa commande est acceptée.

À dire : « Rien n'a été saisi deux fois. Et le client n'a jamais vu votre prix d'achat. »

## 15 minutes : la plateforme entière

Pour un partenaire ou un investisseur. Reprendre les 5 minutes, puis les 10, et ajouter SuperAdmin Demo :

| Écran | À dire |
|---|---|
| Administration > Vue d'ensemble | « Comptes, espaces, abonnements reçus. Aucun chiffre ne vient des affaires des commerçants. » |
| Espaces > une entreprise | « Pour voir ses données, il faut son accord, et cet accord expire. » |
| Caba Market | « Chaque boutique et chaque annonce peuvent être vérifiées. » |
| État du système | « Sauvegardes chiffrées toutes les 30 minutes, et essai de restauration chaque jour. » |

## Les questions difficiles

| Question | Réponse exacte |
|---|---|
| C'est déjà en ligne ? | Non. L'application est complète et essayée ; l'hébergement reste à choisir |
| Combien de clients ? | Aucun à ce jour. Tout ce que vous voyez est fictif |
| Le paiement par carte ? | Pas encore. Espèces à la livraison ; virement pour les abonnements |
| La livraison ? | Le commerçant choisit son transporteur et saisit le numéro du colis |
| Et l'intelligence artificielle ? | Elle lira factures et photos. Développée, pas encore activée |
| Où sont les données ? | Sur cet ordinateur pour la démonstration. Le lieu de l'hébergement définitif n'est pas décidé |
| Est-ce sûr ? | Les entreprises sont séparées par deux contrôles et des essais automatiques. Un test d'intrusion par une personne extérieure reste à faire |

## Si quelque chose bloque

| Signe | Que faire |
|---|---|
| Le site ne répond pas | `SITE=demo scripts/deploy.sh`, environ trois minutes |
| Les données ont été modifiées | `SITE=demo scripts/deploy.sh demo --reset`, trois à cinq minutes |
| Plus le temps | Passer les [vidéos](README.md#vidéos) : elles montrent les mêmes parcours |
