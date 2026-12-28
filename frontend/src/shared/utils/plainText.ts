/** Variantes d'une même lettre arabe : l'utilisateur tape l'une ou l'autre sans y penser. */
const ARABIC_FORMS: Record<string, string> = { ى: 'ي', ة: 'ه', ٱ: 'ا', ـ: '' };

/** Texte sans accents, voyelles arabes ni majuscules, pour chercher sans se soucier de l'écriture. */
export const plainText = (value: string) =>
  value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[ىةٱـ]/g, (letter) => ARABIC_FORMS[letter] ?? letter)
    .toLowerCase();
