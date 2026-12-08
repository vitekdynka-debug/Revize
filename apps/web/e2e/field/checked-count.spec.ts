import { expect, test } from '@playwright/test';
import { PHOTO, createData, login, startInspection } from './helpers.js';

test('only defective equipment: the technician enters the total and the label photo', async ({
  page,
}) => {
  await login(page, 'admin@revize.local', 'admin-heslo-123');
  await expect(page.getByRole('heading', { name: 'Zákazníci' })).toBeVisible();
  const { type } = await createData(page.request, ' počty', 9);
  await page.request.patch(`/api/equipment-types/${type.id}`, {
    data: {
      // The label photo comes from the library introduction of ladders (once).
      protocolTemplate: 'Celkem zkontrolováno {{pocet_zkontrolovanych}} ks.',
      // A workplace check: the introduction (with the label photo) is printed.
      workplaceCheck: true,
      version: (await (await page.request.get(`/api/equipment-types/${type.id}`)).json()).version,
    },
  });

  await page.goto('/teren');
  const inspectionId = await startInspection(page, ' počty');
  await page.getByRole('button', { name: 'Fotky kontroly' }).click();
  const drawer = page.getByRole('dialog', { name: 'Fotky kontroly a počty' });
  // The total of the type (pieces not recorded included), through the outbox.
  const count = drawer.getByLabel('Žebřík (terén počty)');
  await count.fill('120');
  await count.press('Enter');
  // The label photo: its own strip, sent as such.
  const chooser = page.waitForEvent('filechooser');
  await drawer.getByRole('button', { name: 'Vyfotit' }).nth(1).click();
  await (await chooser).setFiles(PHOTO);
  await page
    .getByRole('dialog', { name: 'Upravit fotku' })
    .getByRole('button', { name: 'Uložit fotku' })
    .click();
  await expect(drawer.getByText('Fotka nálepky (1)')).toBeVisible();
  await expect(page.getByText('Vše odesláno')).toBeVisible({ timeout: 30_000 });
  const inspection = await (await page.request.get(`/api/inspections/${inspectionId}`)).json();
  expect(inspection.checkedCounts).toEqual({ [type.id]: 120 });

  // One defect; the office prints only it, with the total and the label photo.
  const items = (await (
    await page.request.get(`/api/inspections/${inspectionId}/items`)
  ).json()) as { id: string; itemNumber: string }[];
  const defective = items.find((i) => i.itemNumber === '90002')!;
  const saved = await page.request.put(`/api/inspections/${inspectionId}/results/${defective.id}`, {
    data: {
      id: crypto.randomUUID(),
      outcome: 'defect',
      defectDescription: 'Prasklá příčka',
      recordedAt: new Date().toISOString(),
    },
  });
  expect(saved.ok()).toBe(true);
  await page.goto(`/kontroly/${inspectionId}`);
  // The office uploads a label photo too (through the device outbox, which runs there as well).
  const officeChooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Vyfotit' }).nth(1).click();
  await (await officeChooser).setFiles(PHOTO);
  await page
    .getByRole('dialog', { name: 'Upravit fotku' })
    .getByRole('button', { name: 'Uložit fotku' })
    .click();
  await expect(page.getByText('Fotka nálepky (2)')).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Protokol' }).click();
  await page.getByLabel('Jen vybavení se závadou').check();
  const preview = page.frameLocator('iframe[title="Náhled protokolu"]');
  await expect(
    preview.getByText(
      'Žebřík (terén počty) – zkontrolováno celkem 120 ks, v protokolu je uvedeno jen vybavení se závadou (1 ks).',
    ),
  ).toBeVisible();
  await expect(preview.getByText('Celkem zkontrolováno 120 ks.')).toBeVisible();
  await expect(preview.locator('.label-photos img')).toHaveCount(2);
  // The table: only the defective ladder.
  await expect(preview.getByRole('cell', { name: 'TZ: 90002' })).toBeVisible();
  await expect(preview.getByRole('cell', { name: 'TZ: 90001' })).toHaveCount(0);

  // The introduction edited for this protocol only.
  await page.getByRole('button', { name: /Úvodní text tohoto protokolu/ }).click();
  const intro = page.getByLabel('Úvodní text protokolu – Žebřík (terén počty)');
  await intro.fill('Zkontrolována pracoviště v Hale C1.\n\n{{foto_nalepky}}');
  await page.getByRole('button', { name: 'Uložit pro tento protokol' }).click();
  await expect(preview.getByText('Zkontrolována pracoviště v Hale C1.')).toBeVisible();
  await expect(page.getByText('upraveno')).toBeVisible();

  // A finding at the end of the defects, written in the protocol preview.
  await page.getByRole('button', { name: 'Přidat zjištění' }).click();
  const finding = page.getByLabel('Zjištění 1');
  await finding.fill('Na 12 vozících chybí brzda kolečka.');
  await finding.blur();
  await expect(preview.getByText('Další zjištění (1)')).toBeVisible();
  await expect(preview.getByText('Na 12 vozících chybí brzda kolečka.')).toBeVisible();
});
