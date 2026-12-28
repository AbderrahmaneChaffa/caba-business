import { expect, test, type Page } from '@playwright/test';
import {
  addToCart,
  breathe,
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
import { closeAdministration, openAdministration } from './superAdmin';

/**
 * Réclamation, signalement et modération sur la boutique de démonstration. Demande que Caba Market soit ouvert.
 * Tout ce que le parcours retire est rétabli à la fin.
 */

const TABS = [
  'Vue d’ensemble',
  'Boutiques',
  'Annonces',
  'Commandes',
  'Réclamations et signalements',
  'Catégories',
  'Réglages',
];

/** Décision de l'administration, avec son motif. */
async function decide(page: Page, action: string, reason: string) {
  await page.getByRole('button', { name: action, exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Motif').fill(reason);
  await dialog.getByRole('button', { name: action, exact: true }).click();
  await expect(dialog).toBeHidden();
}

test('un acheteur se plaint, la boutique répond, l’administration tranche et modère', async ({
  page: buyer,
  browser,
  request,
}) => {
  test.skip(!demoAccounts.has('superadmin'), 'Lancer « php artisan demo:setup »');
  test.setTimeout(480_000);
  const [shopContext, adminContext] = [await browser.newContext(), await browser.newContext()];
  const [seller, admin] = [await shopContext.newPage(), await adminContext.newPage()];
  const errors = [buyer, seller, admin].map(watchErrors);
  const [phone, email] = [newPhone(), newEmail()];

  // Une commande acceptée peut faire l'objet d'une réclamation, une commande en attente non
  await addToCart(buyer, /Montre classique/);
  await buyer.getByRole('link', { name: 'Voir le panier' }).click();
  await choose(buyer.getByLabel('Livraison dans la wilaya'), '16');
  await buyer.getByRole('link', { name: 'Commander' }).click();
  const number = await order(buyer, phone, email);
  await buyer.getByRole('link', { name: 'Suivre la commande' }).click();
  await expect(buyer.getByRole('heading', { name: `Commande ${number}` })).toBeVisible();
  const tracking = buyer.url();
  const complain = buyer.getByRole('button', { name: 'Signaler un problème' });
  await expect(complain).toBeHidden();

  await loginAs(seller, 'owner');
  await seller.goto('/store/orders');
  await seller.getByRole('searchbox').fill(phone);
  await seller
    .getByRole('listitem')
    .filter({ hasText: number })
    .getByRole('link', { name: 'Yacine Haddad' })
    .click();
  await expect(seller.getByRole('heading', { name: `Commande ${number}` })).toBeVisible();
  await seller.getByRole('button', { name: 'Accepter' }).click();
  await expect(seller.getByRole('button', { name: 'Préparer' })).toBeVisible();

  await buyer.reload();
  await complain.click();
  const form = buyer.getByRole('dialog');
  await choose(form.getByLabel('Que se passe-t-il ?'), 'damaged');
  await form.getByLabel('Expliquez le problème').fill('Le verre est fêlé, et la boîte ouverte.');
  await shot(buyer, 'reclamation-saisie');
  await form.getByRole('button', { name: 'Envoyer' }).click();
  await expect(buyer.getByRole('list', { name: 'Échange' })).toContainText('Le verre est fêlé');
  await expect(complain).toBeHidden();
  await shot(buyer, 'reclamation-ouverte', true);

  // La boutique la trouve dans ses notifications et dans le groupe « Réclamations »
  await seller.goto('/notifications');
  await seller
    .getByText(`L’acheteur de la commande ${number} signale un problème.`)
    .first()
    .click();
  const complaint = seller.getByRole('region', { name: 'Réclamation' });
  await expect(complaint).toContainText('Article abîmé ou en panne');
  await complaint
    .getByLabel('Votre réponse')
    .fill('Désolés. Nous vous apportons une autre montre.');
  await complaint.getByRole('button', { name: 'Envoyer' }).click();
  await expect(complaint.getByRole('listitem')).toHaveCount(2);
  await shot(seller, 'reclamation-boutique', true);
  await seller.goto('/store?tab=orders');
  await seller.getByRole('button', { name: /^Réclamations/ }).click();
  await expect(seller.getByRole('listitem').filter({ hasText: number })).toContainText(
    'Réclamation ouverte'
  );
  await shot(seller, 'reclamation-boutique-liste');

  // Un visiteur signale une annonce, sans compte
  await buyer.goto('/market/search');
  await buyer.getByRole('link', { name: /Coque/ }).first().click();
  const offer = buyer.url();
  const title = await buyer.getByRole('heading', { level: 1 }).innerText();
  await buyer.getByRole('button', { name: 'Signaler cette annonce' }).click();
  await choose(buyer.getByRole('dialog').getByLabel('Raison'), 'counterfeit');
  await buyer.getByLabel('Précisions (facultatif)').fill('Le logo n’est pas celui de la marque.');
  await shot(buyer, 'signalement-saisie');
  await buyer.getByRole('dialog').getByRole('button', { name: 'Envoyer' }).click();
  await expect(buyer.getByText('Merci. L’équipe de Caba Market va vérifier.')).toBeVisible();

  // L'administration : ce qui attend, puis la réclamation
  const { nextCode } = await openAdministration(admin);
  await admin.goto('/admin/market');
  await expect(admin.getByText('À traiter')).toBeVisible();
  await ready(admin);
  await shot(admin, 'admin-market', true);
  await admin.getByRole('link', { name: /réclamations? ouvertes?$/ }).click();
  await admin.getByRole('listitem').filter({ hasText: number }).getByRole('link').click();
  await expect(admin.getByText(phone)).toBeVisible();
  await expect(admin.getByRole('list', { name: 'Échange' }).getByRole('listitem')).toHaveCount(2);
  await admin.getByLabel('Votre réponse').fill('La boutique vous livre une montre neuve demain.');
  await admin.getByRole('button', { name: 'Envoyer' }).click();
  await expect(admin.getByRole('list', { name: 'Échange' }).getByRole('listitem')).toHaveCount(3);
  await ready(admin);
  await shot(admin, 'admin-reclamation', true);

  // L'acheteur en est prévenu par e-mail, le lit et répond
  expect(await mailedLink(request, email, /https?:\/\/\S+\/market\/orders\/\S+/)).toContain(number);
  await buyer.goto(tracking);
  await expect(buyer.getByText('La boutique vous livre une montre neuve demain.')).toBeVisible();
  await buyer.getByLabel('Votre réponse').fill('Reçue, merci.');
  await buyer.getByRole('button', { name: 'Envoyer' }).click();
  await expect(buyer.getByRole('list', { name: 'Échange' }).getByRole('listitem')).toHaveCount(4);

  await decide(admin, 'Marquer réglé', 'Montre échangée.');
  await expect(admin.getByRole('button', { name: 'Marquer réglé' })).toBeHidden();
  await buyer.reload();
  await expect(buyer.getByText('Montre échangée.')).toBeVisible();
  await expect(buyer.getByLabel('Votre réponse')).toBeHidden();
  await shot(buyer, 'reclamation-close', true);

  // Le signalement mène à l'annonce, qui disparaît de la vitrine
  await breathe(admin);
  await admin.goto('/admin/market?tab=cases&kind=report&status=open');
  await admin.getByRole('listitem').filter({ hasText: title }).getByRole('link').first().click();
  await expect(admin.getByText('Le logo n’est pas celui de la marque.')).toBeVisible();
  await shot(admin, 'admin-signalement');
  const report = admin.url();
  await admin.getByRole('link', { name: title }).click();
  await expect(admin.getByRole('heading', { level: 1, name: title })).toBeVisible();
  await ready(admin);
  await shot(admin, 'admin-annonce', true);
  await decide(admin, 'Retirer', 'Marque imitée.');
  await expect(admin.getByRole('button', { name: 'Rétablir' })).toBeVisible();
  await buyer.goto(offer);
  await expect(buyer.getByText('Cette annonce n’est plus en ligne')).toBeVisible();
  await admin.goto(report);
  await decide(admin, 'Marquer réglé', 'Annonce retirée.');

  // Rétablie, elle attend que son commerçant la remette en ligne
  await admin.goBack();
  await admin.goto('/admin/market?tab=listings&status=removed');
  await admin.getByRole('link', { name: title }).click();
  await decide(admin, 'Rétablir', 'Vérification faite.');
  await seller.goto('/store?tab=listings');
  await seller.getByRole('link', { name: title }).click();
  await seller.getByRole('button', { name: 'Mettre en ligne' }).first().click();
  await expect(seller.getByRole('button', { name: 'Mettre en pause' })).toBeVisible();
  await buyer.goto(offer);
  await expect(buyer.getByRole('heading', { level: 1, name: title })).toBeVisible();

  // Suspendre la boutique la ferme aussitôt, la rétablir la rouvre
  await breathe(admin);
  await admin.goto('/admin/market?tab=stores');
  await admin.getByRole('searchbox').fill('Caba Démo');
  await admin
    .getByRole('link', { name: /Caba Démo/ })
    .first()
    .click();
  await expect(admin.getByRole('heading', { name: 'Ce que lisent les acheteurs' })).toBeVisible();
  await ready(admin);
  await shot(admin, 'admin-boutique', true);
  await decide(admin, 'Suspendre', 'Contrôle en cours.');
  await buyer.goto('/market/shops/caba-demo');
  await expect(buyer.getByText('Cette boutique n’est pas ouverte')).toBeVisible();
  await decide(admin, 'Rétablir', 'Contrôle terminé.');
  await buyer.reload();
  await expect(buyer.getByRole('heading', { level: 1, name: /Caba Démo/ })).toBeVisible();

  // Une catégorie créée se choisit dans la vitrine, puis disparaît
  await breathe(admin);
  await admin.goto('/admin/market?tab=categories');
  await admin.getByRole('button', { name: 'Nouvelle catégorie' }).click();
  const category = admin.getByRole('dialog');
  await category.getByLabel('Nom en français').fill('Tapis du parcours');
  await category.getByLabel('Nom en arabe').fill('زرابي');
  await category.getByLabel('Nom en anglais').fill('Rugs');
  await category.getByRole('radio', { name: 'Dessin 8' }).check({ force: true });
  await shot(admin, 'admin-categorie-saisie');
  await category.getByRole('button', { name: 'Enregistrer' }).click();
  const created = admin.getByRole('listitem').filter({ hasText: 'Tapis du parcours' });
  await expect(created).toBeVisible();
  await admin.getByRole('button', { name: 'Monter Tapis du parcours' }).click();
  await expect(admin.getByRole('button', { name: 'Descendre Tapis du parcours' })).toBeEnabled();
  await admin.getByRole('button', { name: 'Supprimer Tapis du parcours' }).click();
  await admin.getByRole('alertdialog').getByRole('button', { name: 'Supprimer' }).click();
  await expect(created).toBeHidden();

  // Un réglage de Caba Market n'en change aucun autre
  await admin.goto('/admin/market?tab=settings');
  const hours = admin.getByLabel('Heures laissées à la boutique pour répondre');
  const before = await hours.inputValue();
  for (const value of ['48', before]) {
    await hours.fill(value);
    await admin.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(admin.getByText('Enregistré').first()).toBeVisible();
  }
  await expect(admin.getByLabel('Ouvrir Caba Market au public')).toBeChecked();

  // Chaque onglet, sur ordinateur, puis en arabe et en sombre sur un petit téléphone
  await admin.goto('/admin/market');
  for (const [index, name] of TABS.entries()) {
    await breathe(admin, 15);
    await admin.getByRole('tab', { name }).click();
    await expect(admin.getByRole('tabpanel')).toBeVisible();
    await ready(admin);
    await shot(admin, `admin-market-${index}`, true);
  }
  await admin.evaluate(() => {
    localStorage.setItem('locale', 'ar');
  });
  await admin.setViewportSize({ width: 360, height: 780 });
  await admin.emulateMedia({ colorScheme: 'dark' });
  for (const tab of [
    'overview',
    'stores',
    'listings',
    'orders',
    'cases',
    'categories',
    'settings',
  ]) {
    await breathe(admin, 15);
    await admin.goto(`/admin/market?tab=${tab}`);
    await ready(admin);
    await expectNoOverflow(admin);
    await shot(admin, `admin-market-ar-${tab}`, true);
  }
  await admin.evaluate(() => {
    localStorage.setItem('locale', 'fr');
  });
  await admin.setViewportSize({ width: 1280, height: 720 });

  await breathe(admin);
  await closeAdministration(admin, nextCode);
  expect(errors.flat()).toEqual([]);
  await shopContext.close();
  await adminContext.close();
});
