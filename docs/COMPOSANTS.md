# Composants de sélection

Ce guide dit quel composant utiliser dans un nouveau formulaire. Il s'adresse à la personne qui développe l'interface.

Les composants sont dans [shared/components](../frontend/src/shared/components). Ils suivent les modèles de shadcn/ui, posés sur Radix, `cmdk` et React Day Picker. Aucun formulaire n'utilise plus la liste ou le calendrier du navigateur.

## Lequel choisir

| Besoin | Champ de formulaire | Filtre de liste |
|---|---|---|
| Quelques choix fixes : un état, une méthode | `SelectField` | `FilterSelect` |
| Une liste qui grandit : fournisseur, voyage, catégorie, pays | `ComboboxField` | `FilterCombobox` |
| Plusieurs choix à la fois | `MultiSelectField` | - |
| Une date | `DateField` | `DateFilter`, `DateRangeFilter` |
| Une date et une heure | `DateTimeField` | - |
| Un produit, avec son stock et son code | `ProductPicker` | - |

Dans une liste de filtres dont la longueur n'est pas connue d'avance, `Filter` choisit seul entre `FilterSelect` et `FilterCombobox`.

Listes toutes prêtes : `CountrySelect`, `CurrencySelect`, `TripSelect`. Drapeaux et symboles viennent de `useOptionBuilders`.

## Dans un formulaire

```tsx
const form = useApiForm(schema, defaults);

<ComboboxField
  label={t('field.supplier')}
  options={suppliers}      // { value, label, icon, hint, keywords, group, disabled }
  source={query}           // chargement, erreur et nouvel essai
  error={form.errors.supplier_id}
  {...form.register('supplier_id')}
/>
```

- La valeur est celle que l'API attend. Une date reste au format `AAAA-MM-JJ`, quelle que soit la façon dont elle est écrite à l'écran.
- `register` fonctionne comme sur un champ ordinaire : validation, remise à zéro et message du serveur n'ont pas changé.
- La valeur vide veut dire « aucun choix ».

## Ce que chaque composant fait déjà

- Recherche au-delà de 8 choix, sans tenir compte des accents ni des majuscules.
- États : chargement, erreur avec nouvel essai, liste vide, choix désactivé.
- Clavier : flèches, première lettre, Entrée, Échap.
- Téléphone : la liste s'ouvre en bas de l'écran, au-dessus du clavier.
- Arabe de droite à gauche, thème clair et sombre.

Une date se tape (`28/12/2026`, `28122026`, `28/12`) ou se choisit dans le calendrier. La semaine commence le dimanche.

## Dans un test

```ts
import { choose, choicesOf } from '../../test/choose';

await choose(user, screen.getByLabelText('Devise'), 'EUR');
expect(await choicesOf(user, screen.getByLabelText('Voyage'))).not.toContain('Dubaï');
```

Dans un parcours Playwright, `choose` de [helpers.ts](../frontend/e2e/helpers.ts) fait de même. [selection.spec.ts](../frontend/e2e/selection.spec.ts) ouvre chaque liste de douze pages sur ordinateur, tablette et téléphone, et vérifie qu'elle tient à l'écran.
