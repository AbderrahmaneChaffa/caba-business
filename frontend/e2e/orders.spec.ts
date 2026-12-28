import { expect, test } from '@playwright/test';
import {
  addToCart,
  choose,
  demoAccounts,
  expectNoOverflow,
  loginAs,
  mailedLink,
  newEmail,
  newPhone,
  order,
  ready,
  shot,
  watchErrors,
} from './helpers';

/** Commandes, du panier à la livraison, sur la boutique de démonstration. Demande que Caba Market soit ouvert. */

test('une commande va du panier d’un visiteur à la livraison payée', async ({
  page,
  browser,
  request,
}) => {
  test.skip(!demoAccounts.size, 'E2E_DEMO_FILE absent');
  test.setTimeout(180_000);
  const errors = watchErrors(page);
  const [phone, email] = [newPhone(), newEmail()];

  // Panier : prix, livraison et total viennent de l'API
  await addToCart(page, /Montre classique/, 2);
  await page.getByRole('link', { name: 'Voir le panier' }).click();
  await expect(page.getByRole('heading', { name: 'Panier' })).toBeVisible();
  await choose(page.getByLabel('Livraison dans la wilaya'), '31');
  const summary = page.getByRole('region', { name: 'Récapitulatif' });
  await expect(summary).toContainText(/2.080 DA/);
  await choose(page.getByLabel('Livraison dans la wilaya'), '16');
  await expect(summary).toContainText(/1.780 DA/);
  await shot(page, 'panier');
  await page.getByRole('link', { name: 'Commander' }).click();
  await expect(page.getByLabel('Wilaya', { exact: true })).toContainText('Alger');
  await shot(page, 'commander', true);

  const number = await order(page, phone, email);
  await shot(page, 'commande-envoyee');
  await expect(page.getByRole('link', { name: /^Panier, aucun article/ })).toBeVisible();

  // L'e-mail contient le lien de suivi, qui s'ouvre sans compte
  const link = await mailedLink(request, email, /https?:\/\/\S+\/market\/orders\/\S+/);
  expect(link).toContain(number);
  await page.getByRole('link', { name: 'Suivre la commande' }).click();
  await expect(page.getByRole('heading', { name: `Commande ${number}` })).toBeVisible();
  const steps = page.getByRole('region', { name: 'Suivi' }).getByRole('listitem');
  await expect(steps).toHaveText([/En attente/, 'Confirmée', 'Expédiée', 'Livrée']);
  await shot(page, 'suivi-attente', true);

  // Le commerçant l'accepte : elle devient une vente
  const shop = await browser.newContext();
  const seller = await shop.newPage();
  const sellerErrors = watchErrors(seller);
  await loginAs(seller, 'owner');
  await seller.goto('/store/orders');
  await seller.getByRole('searchbox').fill(phone);
  await expect(seller.getByRole('listitem').filter({ hasText: number })).toBeVisible();
  await shot(seller, 'commandes-liste');
  await seller
    .getByRole('listitem')
    .filter({ hasText: number })
    .getByRole('link', { name: 'Yacine Haddad' })
    .click();
  await expect(seller.getByText(/Répondez avant le/)).toBeVisible();
  await ready(seller);
  await shot(seller, 'commande-a-traiter', true);
  await seller.getByRole('button', { name: 'Accepter' }).click();
  await expect(seller.getByRole('button', { name: 'Préparer' })).toBeVisible();
  // L'acheteur a maintenant sa fiche client
  await expect(seller.getByRole('link', { name: 'Yacine Haddad' })).toHaveAttribute(
    'href',
    /^\/customers\/.{36}$/
  );

  await seller.getByRole('button', { name: 'Autre étape' }).click();
  await seller.getByRole('menuitem', { name: 'Marquer expédiée' }).click();
  await seller.getByLabel('Transporteur (facultatif)').fill('Coursier du quartier');
  await seller.getByLabel('Numéro de colis (facultatif)').fill('A-1042');
  await seller.getByRole('dialog').getByRole('button', { name: 'Marquer expédiée' }).click();
  await expect(seller.getByRole('button', { name: 'Marquer livrée' })).toBeVisible();

  // L'acheteur le voit ; il ne peut plus annuler lui-même
  await page.reload();
  await expect(page.getByText('Coursier du quartier · A-1042')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Annuler la commande' })).toBeHidden();
  await expect(steps).toHaveText([/En attente/, /Confirmée/, /Expédiée/, 'Livrée']);

  await seller.getByRole('button', { name: 'Marquer livrée' }).click();
  await expect(seller.getByLabel('Montant reçu')).toHaveValue('1780');
  await shot(seller, 'commande-remise');
  await seller.getByRole('dialog').getByRole('button', { name: 'Marquer livrée' }).click();
  await expect(seller.getByText('Payée', { exact: true })).toBeVisible();
  await seller.getByRole('link', { name: 'Enregistrer un paiement ou un retour' }).click();
  await expect(seller.getByText(`Cette vente vient de la commande ${number}`)).toBeVisible();
  await expect(seller.getByRole('button', { name: 'Annuler la vente' })).toBeHidden();
  await ready(seller);
  await shot(seller, 'vente-caba-market', true);

  await page.reload();
  await expect(steps.last()).toContainText('Livrée');
  await expect(page.getByText('Payée', { exact: true })).toBeVisible();
  expect([...errors, ...sellerErrors]).toEqual([]);
  await shop.close();
});

test('livrée sans argent, encaissée plus tard, puis rendue et remboursée', async ({
  page,
  browser,
}) => {
  test.skip(!demoAccounts.size, 'E2E_DEMO_FILE absent');
  test.setTimeout(180_000);
  const errors = watchErrors(page);
  await addToCart(page, /Montre classique/);
  await page.goto('/market/cart');
  await choose(page.getByLabel('Livraison dans la wilaya'), '16');
  const number = await order(page, newPhone());
  await page.getByRole('link', { name: 'Suivre la commande' }).click();
  await expect(page.getByRole('heading', { name: `Commande ${number}` })).toBeVisible();

  const shop = await browser.newContext();
  const seller = await shop.newPage();
  const sellerErrors = watchErrors(seller);
  await loginAs(seller, 'owner');
  const row = seller.getByRole('listitem').filter({ hasText: number });
  await seller.goto(`/store?tab=orders&search=${number}`);
  await row.getByRole('link').click();
  await seller.getByRole('button', { name: 'Accepter' }).click();
  await seller.getByRole('button', { name: 'Autre étape' }).click();
  await seller.getByRole('menuitem', { name: 'Marquer livrée' }).click();
  const dialog = seller.getByRole('dialog');
  await dialog.getByRole('checkbox').uncheck();
  await expect(dialog).toContainText('La commande reste dans « À encaisser » jusqu’à son paiement');
  await dialog.getByRole('button', { name: 'Marquer livrée' }).click();
  await expect(dialog).toHaveCount(0);

  // Le livreur n'a rien reversé : la commande attend dans son groupe, sur téléphone aussi
  await seller.goto('/store?tab=orders&group=to_collect');
  await expect(row).toContainText('À payer');
  await shot(seller, 'commandes-a-encaisser');
  await seller.setViewportSize({ width: 360, height: 740 });
  await seller.reload();
  await expect(row).toBeVisible();
  await expectNoOverflow(seller);
  await expect(seller.getByRole('button', { name: /^À encaisser/ })).toBeInViewport({
    ratio: 0.99,
  });
  await shot(seller, 'commandes-a-encaisser-telephone');
  await seller.setViewportSize({ width: 1280, height: 800 });

  await row.getByRole('link').click();
  await seller.getByRole('link', { name: 'Enregistrer un paiement ou un retour' }).click();
  const payments = seller.getByRole('region', { name: 'Paiements' });
  await payments.getByRole('button', { name: 'Encaisser' }).click();
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(seller.getByText('Payée', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText('Payée', { exact: true })).toBeVisible();

  // L'article revient : son prix est rendu, la livraison reste payée
  await seller.getByRole('button', { name: 'Reprendre de la marchandise' }).click();
  await dialog.getByLabel(/^Quantité rendue : /).fill('1');
  await dialog.getByRole('button', { name: 'Enregistrer le retour' }).click();
  await expect(dialog.getByLabel('Montant rendu')).toBeVisible();
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(dialog).toHaveCount(0);
  await page.reload();
  await expect(page.getByText('Remboursée', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Payé, remboursement déduit')).toBeVisible();
  await ready(page);
  await shot(page, 'suivi-remboursee', true);

  await seller.goto('/store?tab=orders&group=to_collect');
  await ready(seller);
  await expect(row).toHaveCount(0);
  expect([...errors, ...sellerErrors]).toEqual([]);
  await shop.close();
});

test('un visiteur retrouve sa commande par son téléphone, puis l’annule', async ({ page }) => {
  const errors = watchErrors(page);
  const phone = newPhone();
  await addToCart(page, /Coque/);
  await page.goto('/market/cart');
  await page.getByRole('radio', { name: 'Retrait à la boutique' }).check();
  await expect(page.getByText('1, rue de la Démonstration')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Commander' })).toBeVisible();
  const number = await order(page, phone);

  await page.goto('/market/orders');
  await page.getByLabel('Numéro de commande').fill(number.toLowerCase());
  await page.getByLabel('Téléphone').fill('0550 99 99 99');
  await page.getByRole('button', { name: 'Voir la commande' }).click();
  await expect(page.getByText(/Aucune commande ne porte ce numéro/)).toBeVisible();
  await page.getByLabel('Téléphone').fill(`+213 ${phone.slice(1)}`);
  await page.getByRole('button', { name: 'Voir la commande' }).click();
  await expect(page.getByRole('heading', { name: `Commande ${number}` })).toBeVisible();

  await page.getByRole('button', { name: 'Annuler la commande' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Annuler la commande' }).click();
  await expect(page.getByText('Annulée à votre demande')).toBeVisible();
  expect(errors).toEqual([]);
});

test('commander tient sur un petit téléphone, en arabe', async ({ page }) => {
  const errors = watchErrors(page);
  await page.setViewportSize({ width: 360, height: 740 });
  await page.addInitScript(() => localStorage.setItem('locale', 'ar'));
  await page.goto('/market/search');
  await page.getByRole('link', { name: /Montre classique/ }).click();
  await expectNoOverflow(page);
  await page.getByRole('button', { name: 'أضف إلى السلة' }).click();
  await shot(page, 'fiche-panier-ar', true);
  await page.getByRole('link', { name: 'عرض السلة' }).click();
  await choose(page.getByLabel('التوصيل إلى ولاية'), '16');
  await expect(page.getByRole('link', { name: 'اطلب', exact: true })).toBeVisible();
  await expectNoOverflow(page);
  await shot(page, 'panier-ar', true);

  await page.getByRole('link', { name: 'اطلب', exact: true }).click();
  await page.getByLabel('الاسم واللقب').fill('ياسين حداد');
  await page.getByLabel('الهاتف').fill(newPhone());
  await page.getByLabel('العنوان', { exact: true }).fill('3 شارع القصبة');
  await expectNoOverflow(page);
  await shot(page, 'commander-ar', true);
  await page.getByRole('button', { name: 'تأكيد الطلب' }).click();
  await expect(page.getByRole('heading', { name: 'أُرسل طلبك' })).toBeVisible();
  await expectNoOverflow(page);
  await shot(page, 'commande-envoyee-ar', true);
  await page.getByRole('link', { name: 'متابعة الطلب' }).click();
  await expect(page.getByRole('heading', { name: /CM-/ })).toBeVisible();
  await expectNoOverflow(page);
  await shot(page, 'suivi-ar', true);
  expect(errors).toEqual([]);
});
