/**
 * Numéro au format international, sans « + », comme l'attend WhatsApp. Un numéro écrit sans indicatif est
 * lu comme un numéro algérien. Null s'il ne ressemble pas à un numéro complet.
 */
export function internationalPhone(phone: string): string | null {
  const digits = phone.replace(/\D/g, '');
  const full =
    phone.trim().startsWith('+') || !digits.startsWith('0')
      ? digits
      : digits.startsWith('00')
        ? digits.slice(2)
        : `213${digits.slice(1)}`;
  // Neuf chiffres commençant par 5, 6 ou 7 : un mobile algérien écrit sans son zéro
  const known = /^[567]\d{8}$/.test(full) ? `213${full}` : full;
  return /^[1-9]\d{9,14}$/.test(known) ? known : null;
}
