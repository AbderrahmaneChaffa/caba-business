import type { Unit } from '../../shared/types';

/** Rapport connu d'avance avec l'unité de base : douzaine et pièce, gramme et kilo. */
export const hasFixedFactor = (unit: Unit, base: Unit) =>
  unit.type === base.type && unit.base_factor !== null && base.base_factor !== null;

/** Unités dont le contenu se définit produit par produit. */
export const packagingUnits = (units: Unit[], base: Unit | undefined) =>
  base ? units.filter((unit) => unit.id !== base.id && !hasFixedFactor(unit, base)) : [];

/** Unités dans lesquelles ce produit peut être acheté ou vendu. */
export const usableUnits = (units: Unit[], base: Unit | undefined, packaged: string[]) =>
  base
    ? units.filter(
        (unit) => unit.id === base.id || packaged.includes(unit.id) || hasFixedFactor(unit, base)
      )
    : [];
