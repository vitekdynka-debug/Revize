import { addMonths, localDay, newId } from '@revize/shared';
import { eq } from 'drizzle-orm';
import { strFromU8, unzipSync } from 'fflate';
import { PDFDocument } from 'pdf-lib';
import sharp from 'sharp';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { auditLog, item } from '../src/db/schema.js';
import { DEMO_INSPECTOR } from '../src/seed/demo.js';
import { ADMIN, bearer, createTestContext, errorCode, type TestContext } from './helpers.js';

let ctx: TestContext;
let admin: string;
let technik: string;
let siteId: string;
let ladderTypeId: string;

type Method = 'GET' | 'PUT' | 'POST' | 'DELETE' | 'PATCH';
const api = (method: Method, url: string, payload?: unknown, as = admin) =>
  ctx.app.inject({ method, url, headers: bearer(as), ...(payload ? { payload } : {}) });

async function upload(url: string, fields: Record<string, string>, data: Buffer, type: string) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.append(key, value);
  form.append('file', new Blob([new Uint8Array(data)], { type }), 'soubor');
  return ctx.app.inject({ method: 'PUT', url, headers: bearer(admin), payload: form });
}

const result = (outcome: 'ok' | 'defect', extra: Record<string, unknown> = {}) => ({
  id: newId(),
  outcome,
  recordedAt: new Date().toISOString(),
  ...extra,
});

/** Ladder inspection with one OK and one defect (with a photo). */
async function inspectionWithResults() {
  const id = newId();
  await api('PUT', `/api/inspections/${id}`, {
    siteId,
    inspectionDate: '2026-11-03',
    equipmentTypeIds: [ladderTypeId],
  });
  const items = (await api('GET', `/api/inspections/${id}/items`)).json<{ id: string }[]>();
  await api('PUT', `/api/inspections/${id}/results/${items[0]!.id}`, result('ok'));
  await api(
    'PUT',
    `/api/inspections/${id}/results/${items[1]!.id}`,
    result('defect', { defectDescription: 'Prasklá příčka', takenOutOfService: true }),
  );
  const jpeg = await sharp({ create: { width: 800, height: 600, channels: 3, background: '#c00' } })
    .jpeg()
    .toBuffer();
  const photo = await upload(
    `/api/photos/${newId()}`,
    { owner: 'result', itemId: items[1]!.id, inspectionId: id },
    jpeg,
    'image/jpeg',
  );
  expect(photo.statusCode).toBe(201);
  return { id, items };
}

beforeAll(async () => {
  ctx = await createTestContext();
});
afterAll(async () => {
  await ctx.app.close();
  await ctx.database.close();
});
beforeEach(async () => {
  await ctx.reset({ seedDemo: true });
  admin = (await ctx.login(ADMIN.email, ADMIN.password)).token;
  technik = (await ctx.login(DEMO_INSPECTOR.email, DEMO_INSPECTOR.password)).token;
  const customers = (await api('GET', '/api/customers')).json<{ id: string }[]>();
  siteId = (await api('GET', `/api/customers/${customers[0]!.id}/sites`)).json<
    { id: string }[]
  >()[0]!.id;
  const types = (await api('GET', '/api/equipment-types')).json<{ id: string; name: string }[]>();
  const ladder = types.find((t) => t.name === 'Žebřík')! as { id: string; version?: number };
  ladderTypeId = ladder.id;
  // These tests check the risk levels (traffic light); ladders are fit / unfit by default
  // (see "fit / unfit" in protocols.test.ts).
  const enabled = await api('PATCH', `/api/equipment-types/${ladderTypeId}`, {
    riskLevels: true,
    version: ladder.version,
  });
  expect(enabled.statusCode, enabled.body).toBe(200);
});

describe('closing and reopening inspections', () => {
  it('closes: results are read-only and checked items get their next inspection date', async () => {
    const { id, items } = await inspectionWithResults();
    expect((await api('POST', `/api/inspections/${id}/close`, {}, technik)).statusCode).toBe(403);

    const closed = await api('POST', `/api/inspections/${id}/close`, {});
    expect(closed.statusCode).toBe(200);
    // Counted from the day the items were checked (today here), not the inspection date
    // (2026-11-03): an inspection started earlier is not due a few days too early.
    const due = addMonths(localDay(new Date().toISOString()), 12);
    expect(closed.json()).toMatchObject({ status: 'closed', nextInspectionDate: due });
    const [checked] = await ctx.database.db.select().from(item).where(eq(item.id, items[0]!.id));
    expect(checked!.nextInspectionDate).toBe(due);
    const [unchecked] = await ctx.database.db.select().from(item).where(eq(item.id, items[2]!.id));
    expect(unchecked!.nextInspectionDate).not.toBe('2027-11-03');

    const write = await api('PUT', `/api/inspections/${id}/results/${items[2]!.id}`, result('ok'));
    expect(errorCode(write)).toBe('inspection_closed');
    expect(errorCode(await api('POST', `/api/inspections/${id}/close`, {}))).toBe(
      'inspection_closed',
    );

    expect((await api('POST', `/api/inspections/${id}/reopen`, { reason: '' })).statusCode).toBe(
      400,
    );
    const reopened = await api('POST', `/api/inspections/${id}/reopen`, {
      reason: 'Doplnění artiklu',
    });
    expect(reopened.json()).toMatchObject({ status: 'open' });
    const audit = await ctx.database.db
      .select()
      .from(auditLog)
      .where(eq(auditLog.action, 'inspection.reopen'));
    expect(audit[0]?.reason).toBe('Doplnění artiklu');
  });

  it('uses the date given for the whole inspection', async () => {
    const { id, items } = await inspectionWithResults();
    await api('POST', `/api/inspections/${id}/close`, { nextInspectionDate: '2027-05-31' });
    const [row] = await ctx.database.db.select().from(item).where(eq(item.id, items[1]!.id));
    expect(row!.nextInspectionDate).toBe('2027-05-31');
  });
});

describe('organization settings and protocol', () => {
  it('lets only administrators change company details and the logo', async () => {
    const body = {
      name: 'Revize Novák s.r.o.',
      settings: {
        companyId: '87654321',
        address: 'Revizní 5, 602 00 Brno',
        phone: '+420 777 000 111',
        email: 'kancelar@revize-novak.cz',
        web: '',
        protocolIssueDate: '01.10.2026',
        protocolVersion: '1',
        pageFooter: 'BOZP • PO • REVIZE',
        protocolFooter: 'Protokol byl vyhotoven elektronicky.',
      },
    };
    expect((await api('PUT', '/api/organization', body, technik)).statusCode).toBe(403);
    expect((await api('PUT', '/api/organization', body)).json()).toMatchObject({
      name: 'Revize Novák s.r.o.',
      hasLogo: false,
    });
    const png = await sharp({
      create: { width: 300, height: 100, channels: 3, background: '#1c4e80' },
    })
      .png()
      .toBuffer();
    expect(
      errorCode(await upload('/api/organization/logo', {}, Buffer.from('x'), 'text/plain')),
    ).toBe('invalid_logo');
    const logo = await upload('/api/organization/logo', {}, png, 'image/png');
    expect(logo.json().hasLogo).toBe(true);
    expect((await api('GET', '/api/organization/logo')).headers['content-type']).toBe('image/png');
  });

  it('prints the traffic light, leaves out minor defects not to include, filters by type', async () => {
    const { id, items } = await inspectionWithResults();
    await api(
      'PUT',
      `/api/inspections/${id}/results/${items[2]!.id}`,
      result('defect', {
        defectDescription: 'Odřený lak',
        severity: 'green',
        includeInProtocol: false,
      }),
    );
    const listed = (await api('GET', `/api/inspections/${id}/items`)).json();
    expect(listed[2].result).toMatchObject({ severity: 'green', includeInProtocol: false });
    expect(listed[1].result).toMatchObject({ severity: 'red', takenOutOfService: true });

    const html = (await api('GET', `/api/inspections/${id}/protocol.html`)).body;
    expect(html).toContain('Červené riziko (1)');
    expect(html).toContain('Prasklá příčka');
    expect(html).not.toContain('Odřený lak');

    const racks = (await api('GET', '/api/equipment-types'))
      .json()
      .find((t: { name: string }) => t.name === 'Regál');
    const onlyRacks = (
      await api('GET', `/api/inspections/${id}/protocol.html?equipmentTypeId=${racks.id}`)
    ).body;
    expect(onlyRacks).not.toContain('Prasklá příčka');
    expect(onlyRacks).not.toContain('<h3>Žebříky a schůdky</h3>');
  });

  it('combines several types in one protocol or makes one protocol per type', async () => {
    const id = newId();
    // An inspection of all types of the site (ladders and racks).
    await api('PUT', `/api/inspections/${id}`, { siteId, inspectionDate: '2026-11-03' });
    const types = (await api('GET', '/api/equipment-types')).json<{ id: string; name: string }[]>();
    const rack = types.find((t) => t.name === 'Regál')!.id;
    const both = (
      await api(
        'GET',
        `/api/inspections/${id}/protocol.html?equipmentTypeIds=${ladderTypeId},${rack}`,
      )
    ).body;
    // The texts of all chosen categories.
    expect(both).toContain('<h3>Žebříky a schůdky</h3>');
    expect(both).toContain('<h3>Regály</h3>');
    // Ladders and racks are no workplace check: no introduction, nothing to edit.
    expect(both).not.toContain('<div class="intro">');
    const intros = (
      await api(
        'GET',
        `/api/inspections/${id}/protocol-intros?equipmentTypeIds=${ladderTypeId},${rack}`,
      )
    ).json<{ kind: string; key: string }[]>();
    expect(intros.filter((i) => i.kind === 'intro')).toEqual([]);
    await api('PUT', `/api/inspections/${id}/protocol-intros/all`, {
      text: 'Kontrola regálů a žebříků v Hale C1.',
    });
    const edited = (
      await api(
        'GET',
        `/api/inspections/${id}/protocol.html?equipmentTypeIds=${ladderTypeId},${rack}`,
      )
    ).body;
    // A text written for this protocol is printed all the same.
    expect(edited).toContain('Kontrola regálů a žebříků v Hale C1.');
    const ladderHtml = (
      await api('GET', `/api/inspections/${id}/protocol.html?equipmentTypeIds=${ladderTypeId}`)
    ).body;
    expect(ladderHtml).not.toContain('<div class="intro">');
    const ladderOnly = await api(
      'GET',
      `/api/inspections/${id}/protocol.pdf?equipmentTypeIds=${ladderTypeId}`,
    );
    expect(ladderOnly.headers['content-disposition']).toContain(
      'protokol-Provozovna-Brno-2026-11-03-Zebrik.pdf',
    );
    const perType = await api('GET', `/api/inspections/${id}/protocols.zip`);
    expect(perType.statusCode).toBe(200);
    const files = Object.keys(unzipSync(new Uint8Array(perType.rawPayload))).sort();
    expect(files).toEqual([
      'protokol-Provozovna-Brno-2026-11-03-Regal.pdf',
      'protokol-Provozovna-Brno-2026-11-03-Zebrik.pdf',
    ]);
  }, 60_000);

  it("prints the lead technician's own authorization from the profile", async () => {
    const saved = await api('PATCH', '/api/auth/me', { certification: 'Osvědčení č. 42/2025' });
    expect(saved.json()).toMatchObject({ certification: 'Osvědčení č. 42/2025' });
    const { id } = await inspectionWithResults();
    const html = (await api('GET', `/api/inspections/${id}/protocol.html`)).body;
    expect(html).toContain('Osvědčení č. 42/2025');
    // Per equipment type: a ladder protocol prints the ladder authorization alone.
    const perType = await api('PATCH', '/api/auth/me', {
      certification: 'Osvědčení č. 42/2025',
      certifications: { [ladderTypeId]: 'Žebříky č. 7/2026' },
    });
    expect(perType.statusCode, perType.body).toBe(200);
    const ladders = (await api('GET', `/api/inspections/${id}/protocol.html`)).body;
    expect(ladders).toContain('Žebříky č. 7/2026');
    expect(ladders).not.toContain('Osvědčení č. 42/2025');
    expect((await api('GET', '/api/auth/me')).json()).toMatchObject({
      certifications: { [ladderTypeId]: 'Žebříky č. 7/2026' },
    });
    // Each user has their own; an administrator sets it in Uživatelé too.
    expect((await api('GET', '/api/auth/me', undefined, technik)).json()).toMatchObject({
      certification: '',
    });
  });

  it('rates types without risk levels as fit / unfit; office leaves photos out', async () => {
    const type = (await api('GET', `/api/equipment-types/${ladderTypeId}`)).json<{
      version: number;
    }>();
    const off = await api('PATCH', `/api/equipment-types/${ladderTypeId}`, {
      riskLevels: false,
      version: type.version,
    });
    expect(off.json()).toMatchObject({ riskLevels: false });
    const { id, items } = await inspectionWithResults();
    // A minor level sent for a fit / unfit type is stored as unfit: out of service.
    const amber = await api(
      'PUT',
      `/api/inspections/${id}/results/${items[2]!.id}`,
      result('defect', { severity: 'amber', defectDescription: 'Uvolněná patka' }),
    );
    expect(amber.json()).toMatchObject({ severity: 'red', takenOutOfService: true });
    // A defect not preventing safe operation (green): recorded, stays in use, always printed.
    const minor = await api(
      'PUT',
      `/api/inspections/${id}/results/${items[3]!.id}`,
      result('defect', {
        severity: 'green',
        defectDescription: 'Chybí štítek',
        includeInProtocol: false,
      }),
    );
    expect(minor.json()).toMatchObject({
      severity: 'green',
      takenOutOfService: false,
      includeInProtocol: true,
    });
    let html = (await api('GET', `/api/inspections/${id}/protocol.html`)).body;
    expect(html).toContain('Závady bránící bezpečnému provozu (2)');
    expect(html).toContain('Závady nebránící bezpečnému provozu (1)');
    expect(html).not.toContain('riziko');
    expect(html).toContain('Uvolněná patka – nevyhovuje');
    expect(html).toContain('Chybí štítek – závada nebránící bezpečnému provozu');
    // Only red defects chosen: the fit / unfit groups stay.
    const redOnly = (await api('GET', `/api/inspections/${id}/protocol.html?defects=red`)).body;
    expect(redOnly).toContain('Závady nebránící bezpečnému provozu (1)');
    expect(html).toContain('data:image/jpeg;base64,');

    // The office leaves the photos of one defect out of the protocol (audited).
    const photos = await api(
      'PUT',
      `/api/inspections/${id}/results/${items[1]!.id}/photos-in-protocol`,
      { photosInProtocol: false },
    );
    expect(photos.statusCode, photos.body).toBe(200);
    expect(photos.json()).toMatchObject({ photosInProtocol: false });
    html = (await api('GET', `/api/inspections/${id}/protocol.html`)).body;
    expect(html).toContain('Prasklá příčka');
    expect(html).not.toContain('data:image/jpeg;base64,');
    const listed = (await api('GET', `/api/inspections/${id}/items`)).json<
      { id: string; result: { photosInProtocol: boolean } | null }[]
    >();
    expect(listed.find((i) => i.id === items[1]!.id)!.result!.photosInProtocol).toBe(false);
    // Read-only once closed.
    await api('POST', `/api/inspections/${id}/close`, {});
    const closed = await api(
      'PUT',
      `/api/inspections/${id}/results/${items[1]!.id}/photos-in-protocol`,
      { photosInProtocol: true },
    );
    expect(closed.statusCode).toBe(409);
  });

  it('renders the protocol as HTML and PDF, draft until closed', async () => {
    const { id, items } = await inspectionWithResults();
    await api(
      'PUT',
      `/api/inspections/${id}/results/${items[2]!.id}`,
      result('defect', { severity: 'amber', defectDescription: 'Uvolněná patka' }),
    );
    const html = (await api('GET', `/api/inspections/${id}/protocol.html`)).body;
    expect(html).toContain('Protokol o kontrole technického vybavení');
    expect(html).toContain('PŘEDBĚŽNÝ PROTOKOL');
    // The preview has one header: the page count is the layout's estimate.
    expect(html).toMatch(/Stránka<br>1 z [1-9]\d*</);
    // Header without settings: no form issue date (not a date of the inspection), version 1.
    expect(html).toContain(
      'Datum vydání formuláře:<br>Form issue date:</td><td class="center"></td>',
    );
    expect(html).toContain('<td class="center">1</td>');
    expect(html).toContain('Ukázkový sklad s.r.o.');
    expect(html).toContain('Prasklá příčka');
    // The defect card under its risk level (explained once in the group heading).
    expect(html).toContain('Červené riziko (1)<span>okamžitě vyprázdnit a vyřadit z užívání');
    // The photo at 300 dpi of its printed size (layout: 50 mm high).
    expect(html).toMatch(/style="height:50mm;width:\d+(\.\d)?mm"/);
    // "Co nejkratší protokol": the minimal photos even for a short protocol.
    const shortest = (await api('GET', `/api/inspections/${id}/protocol.html?size=shortest`)).body;
    expect(shortest).toMatch(/style="height:35mm;width:\d+(\.\d)?mm"/);
    // Only red defects get cards: the green one is left out of the cards.
    const redOnly = (await api('GET', `/api/inspections/${id}/protocol.html?defects=red`)).body;
    expect(html).toContain('Žluté riziko (1)');
    expect(redOnly).toContain('Červené riziko (1)');
    expect(redOnly).not.toContain('Žluté riziko (');
    // The table on page 1 names the level in short only.
    expect(html).toContain('Prasklá příčka – červené riziko');
    expect(html).toContain('Uvolněná patka – žluté riziko');
    // PDF and Word follow the choice too.
    const redDocx = await api('GET', `/api/inspections/${id}/protocol.docx?defects=red`);
    const allDocx = await api('GET', `/api/inspections/${id}/protocol.docx`);
    expect(redDocx.rawPayload.length).toBeLessThan(allDocx.rawPayload.length);
    expect(html).toContain('data:image/jpeg;base64,');
    // Only the protocol text of the type in the protocol.
    expect(html).toContain('<h3>Žebříky a schůdky</h3>');
    expect(html).not.toContain('<h3>Regály</h3>');
    expect(html).not.toContain('{{');

    const pdf = await api('GET', `/api/inspections/${id}/protocol.pdf`);
    expect(pdf.statusCode).toBe(200);
    expect(pdf.headers['content-type']).toBe('application/pdf');
    expect(pdf.headers['content-disposition']).toContain('protokol-Provozovna-Brno-2026-11-03.pdf');
    expect(pdf.rawPayload.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pdf.rawPayload.length).toBeGreaterThan(20_000);

    // Appendix for the customer with the chosen columns.
    const columns = (await api('GET', `/api/inspections/${id}/protocol-columns`)).json();
    expect(columns.map((c: { key: string }) => c.key)).toEqual(
      expect.arrayContaining(['itemNumber', 'designation', 'result', 'field:manufacturer']),
    );
    // Only the fields of the protocol's types are offered (a type not in it: none).
    const otherType = (
      await api('GET', `/api/inspections/${id}/protocol-columns?equipmentTypeIds=${newId()}`)
    ).json();
    expect(otherType.some((c: { key: string }) => c.key.startsWith('field:'))).toBe(false);
    const withList = (
      await api(
        'GET',
        `/api/inspections/${id}/protocol.html?appendix=always&columns=itemNumber,field:manufacturer,result,unknown`,
      )
    ).body;
    expect(withList).toContain('Příloha 1 – tabulka kontrolovaného vybavení');
    expect(withList).toContain('Kontrolované vybavení viz Příloha 1');
    expect(withList).toContain('která je nedílnou součástí tohoto protokolu');
    expect(withList).toContain('<th class="grey">Číslo TZ</th><th class="grey">Výrobce</th>');
    // Not fit for safe operation (the red defect): bold and red.
    expect(withList).toContain('<tr class="unsafe"><td>');
    // Items without a result can be left out of the tables.
    const listOf = async (query: string) =>
      (
        await api(
          'GET',
          `/api/inspections/${id}/protocol.html?appendix=always&columns=itemNumber,note${query}`,
        )
      ).body;
    expect(await listOf('')).toContain('Nezkontrolováno');
    expect(await listOf('&unchecked=hide')).not.toContain('Nezkontrolováno');
    const docxList = await api(
      'GET',
      `/api/inspections/${id}/protocol.docx?appendix=always&columns=itemNumber`,
    );
    const listXml = strFromU8(unzipSync(new Uint8Array(docxList.rawPayload))['word/document.xml']!);
    expect(listXml).toContain('Příloha');
    expect(listXml).toContain('w:orient="landscape"');
    expect(listXml).toContain('w:color w:val="E00000"');
    // The appendix pages of the PDF are A4 landscape, the protocol stays portrait.
    const listPdf = await PDFDocument.load(
      (
        await api(
          'GET',
          `/api/inspections/${id}/protocol.pdf?appendix=always&columns=itemNumber,result,defect`,
        )
      ).rawPayload,
    );
    const widths = listPdf.getPages().map((p) => Math.round(p.getWidth()));
    expect(widths[0]).toBe(595);
    expect(widths.at(-1)).toBe(842);
    if (process.env.PROTOCOL_SAMPLE) {
      const fs = await import('node:fs');
      fs.writeFileSync(process.env.PROTOCOL_SAMPLE, await listPdf.save());
    }

    // Příloha 1 on its own (landscape only, with the page header).
    const alone = await api('GET', `/api/inspections/${id}/protocol.pdf?part=appendix`);
    expect(alone.headers['content-disposition']).toContain('priloha-1-');
    const alonePdf = await PDFDocument.load(alone.rawPayload);
    expect(alonePdf.getPages().every((p) => Math.round(p.getWidth()) === 842)).toBe(true);
    const aloneHtml = (await api('GET', `/api/inspections/${id}/protocol.html?part=appendix`)).body;
    expect(aloneHtml).toContain('Příloha 1 – tabulka kontrolovaného vybavení');
    expect(aloneHtml).not.toContain('PŘI VÝSLEDKU');

    // Two A4 pages on one landscape A4 sheet.
    const twoUp = await api('GET', `/api/inspections/${id}/protocol.pdf?layout=two-up`);
    expect(twoUp.headers['content-disposition']).toContain('-2-na-list.pdf');
    const sheets = await PDFDocument.load(twoUp.rawPayload);
    const pages = await PDFDocument.load(pdf.rawPayload);
    expect(sheets.getPageCount()).toBe(Math.ceil(pages.getPageCount() / 2));
    const { width, height } = sheets.getPage(0).getSize();
    expect(Math.round(width)).toBe(842);
    expect(Math.round(height)).toBe(595);
    // With Příloha 1: the landscape table keeps a whole sheet, the portrait pages are paired.
    const single = await PDFDocument.load(
      (await api('GET', `/api/inspections/${id}/protocol.pdf?appendix=always`)).rawPayload,
    );
    const landscape = single.getPages().filter((p) => p.getWidth() > p.getHeight()).length;
    expect(landscape).toBeGreaterThan(0);
    const portrait = single.getPageCount() - landscape;
    const imposed = await PDFDocument.load(
      (await api('GET', `/api/inspections/${id}/protocol.pdf?appendix=always&layout=two-up`))
        .rawPayload,
    );
    expect(imposed.getPageCount()).toBe(Math.ceil(portrait / 2) + landscape);

    // Word: a DOCX (ZIP) with the texts, the table and the photo.
    const docx = await api('GET', `/api/inspections/${id}/protocol.docx`);
    expect(docx.headers['content-type']).toContain('wordprocessingml');
    const files = unzipSync(new Uint8Array(docx.rawPayload));
    const xml = strFromU8(files['word/document.xml']!);
    expect(xml).toContain('Protokol o kontrole technického vybavení');
    expect(xml).toContain('Prasklá příčka');
    expect(xml).toContain('Žebříky a schůdky');
    expect(Object.keys(files).some((f) => f.startsWith('word/media/'))).toBe(true);
    expect(strFromU8(files['word/header1.xml']!)).toContain('Datum vydání formuláře');

    await api('POST', `/api/inspections/${id}/close`, {});
    const final = (await api('GET', `/api/inspections/${id}/protocol.html`)).body;
    expect(final).not.toContain('PŘEDBĚŽNÝ PROTOKOL');
  }, 60_000);
});

describe('only defective equipment in the protocol', () => {
  it('counts the checked pieces, lists only defects and prints the label photo', async () => {
    const { id, items } = await inspectionWithResults();
    const numbers = (await api('GET', `/api/inspections/${id}/items`)).json<
      { id: string; itemNumber: string | null }[]
    >();
    const okNumber = numbers.find((i) => i.id === items[0]!.id)!.itemNumber!;
    const ladder = (await api('GET', `/api/equipment-types/${ladderTypeId}`)).json<{
      version: number;
    }>();
    const text =
      'Celkem bylo zkontrolováno {{pocet_zkontrolovanych}} žebříků.\n\nPracoviště:\n{{pracoviste}}';
    expect(
      (
        await api('PATCH', `/api/equipment-types/${ladderTypeId}`, {
          protocolTemplate: text,
          // A workplace check prints the introduction (ladders do not by default).
          workplaceCheck: true,
          version: ladder.version,
        })
      ).statusCode,
    ).toBe(200);

    // The total is entered per type (the technician may too); null goes back to counting.
    const counted = await api('PUT', `/api/inspections/${id}/checked-counts/${ladderTypeId}`, {
      count: 199,
    });
    expect(counted.statusCode, counted.body).toBe(200);
    expect(counted.json().checkedCounts).toEqual({ [ladderTypeId]: 199 });
    expect(
      (
        await api(
          'PUT',
          `/api/inspections/${id}/checked-counts/${ladderTypeId}`,
          { count: 199 },
          technik,
        )
      ).statusCode,
    ).toBe(200);

    // A label photo (uploaded as such) and an overview photo turned into one and back.
    const jpeg = await sharp({
      create: { width: 400, height: 300, channels: 3, background: '#0a0' },
    })
      .jpeg()
      .toBuffer();
    // A long narrow label (4:1), as the user cut it.
    const strip = await sharp({
      create: { width: 800, height: 200, channels: 3, background: '#ff0' },
    })
      .jpeg()
      .toBuffer();
    const label = await upload(
      `/api/photos/${newId()}`,
      { owner: 'inspection', inspectionId: id, purpose: 'label' },
      strip,
      'image/jpeg',
    );
    expect(label.statusCode, label.body).toBe(201);
    expect(label.json().purpose).toBe('label');
    const overviewId = newId();
    await upload(
      `/api/photos/${overviewId}`,
      { owner: 'inspection', inspectionId: id },
      jpeg,
      'image/jpeg',
    );
    const toggled = await api('PUT', `/api/photos/${overviewId}/purpose`, { purpose: 'label' });
    expect(toggled.json().purpose).toBe('label');
    await api('PUT', `/api/photos/${overviewId}/purpose`, { purpose: null });

    const list = '&appendix=always&columns=itemNumber,note';
    const all = (await api('GET', `/api/inspections/${id}/protocol.html?items=all${list}`)).body;
    expect(all).toContain(`<td>${okNumber}</td>`);
    expect(all).toContain('Celkem bylo zkontrolováno 199 žebříků.');
    // The library introduction of the type: right after the table with the dates, before the
    // instructions.
    const intro = all.indexOf('<div class="intro">');
    expect(intro).toBeGreaterThan(all.indexOf('Následnou kontrolu provést'));
    expect(intro).toBeLessThan(all.indexOf('Pokyny k provádění kontrol'));
    expect(all).toContain('byla provedena kontrola přenosných žebříků dle ČSN EN 131.');
    expect(all).toContain('Celkem bylo zkontrolováno 199 žebříků.');
    // The halls of the checked items as a list.
    expect(all).toMatch(/<p>Pracoviště:<\/p><ul><li>[^<]+<\/li>/);
    // One label photo in the texts; the other inspection photo stays in Fotodokumentace.
    expect(all.match(/<div class="label-photos"><img/g)).toHaveLength(1);
    // Not cropped: 2 cm high at 300 dpi, the width following its 4:1 proportions.
    const src = /<div class="label-photos"><img src="data:image\/jpeg;base64,([^"]+)"/.exec(
      all,
    )![1]!;
    const size = await sharp(Buffer.from(src, 'base64')).metadata();
    expect(size.height).toBe(236);
    expect(size.width).toBe(944);

    const defects = (await api('GET', `/api/inspections/${id}/protocol.html?items=defects${list}`))
      .body;
    expect(defects).not.toContain(`<td>${okNumber}</td>`);
    expect(defects).toContain('Vybavení se závadou viz Příloha 1');
    // With only the defects, the table fits on page 1.
    const inline = (await api('GET', `/api/inspections/${id}/protocol.html?items=defects`)).body;
    expect(inline).toContain('Technické vybavení se závadou – Žebřík');
    expect(defects).toContain(
      'Žebřík – zkontrolováno celkem 199 ks, v protokolu je uvedeno jen vybavení se závadou (1 ks).',
    );
    expect(defects).toContain(
      'Příloha 1 – tabulka kontrolovaného vybavení, které vykazovalo závady',
    );
    const docx = await api('GET', `/api/inspections/${id}/protocol.docx?items=defects`);
    const xml = strFromU8(unzipSync(new Uint8Array(docx.rawPayload))['word/document.xml']!);
    expect(xml).toContain('zkontrolováno celkem 199 ks');
    expect(xml).toContain('<w:drawing>');

    // The introduction can be edited for this protocol only; the type keeps its text.
    const intros = (await api('GET', `/api/inspections/${id}/protocol-intros`))
      .json<{ kind: string; key: string; text: string; custom: boolean }[]>()
      .filter((e) => e.kind === 'intro');
    expect(intros).toHaveLength(1);
    expect(intros[0]).toMatchObject({ key: ladderTypeId, custom: false });
    // The editor gets the text with its placeholders: numbers stay current when changed later.
    expect(intros[0]!.text).toContain(
      'Celkem bylo zkontrolováno {{pocet_zkontrolovanych}} žebříků.',
    );
    const edited = await api('PUT', `/api/inspections/${id}/protocol-intros/${ladderTypeId}`, {
      text: 'Zkontrolována pracoviště v Hale C1: {{pocet_zkontrolovanych}} ks.',
    });
    expect(edited.statusCode, edited.body).toBe(204);
    const own = (await api('GET', `/api/inspections/${id}/protocol.html`)).body;
    expect(own).toContain('Zkontrolována pracoviště v Hale C1: 199 ks.');
    expect(own).not.toContain('byla provedena kontrola přenosných žebříků');
    const type = (await api('GET', `/api/equipment-types/${ladderTypeId}`)).json<{
      protocolIntro: string;
    }>();
    expect(type.protocolIntro).toContain('přenosných žebříků');
    expect(
      (await api('GET', `/api/inspections/${id}/protocol-intros`)).json<{ custom: boolean }[]>()[0]!
        .custom,
    ).toBe(true);
    await api('PUT', `/api/inspections/${id}/protocol-intros/${ladderTypeId}`, { text: null });
    expect((await api('GET', `/api/inspections/${id}/protocol.html`)).body).toContain(
      'byla provedena kontrola přenosných žebříků',
    );

    // Closed: the count cannot change any more.
    await api('POST', `/api/inspections/${id}/close`, {});
    expect(
      errorCode(
        await api('PUT', `/api/inspections/${id}/checked-counts/${ladderTypeId}`, { count: 5 }),
      ),
    ).toBe('inspection_closed');
    expect(
      errorCode(
        await api('PUT', `/api/inspections/${id}/protocol-intros/${ladderTypeId}`, { text: 'x' }),
      ),
    ).toBe('inspection_closed');
  }, 60_000);
});

describe('protocol categories', () => {
  it('prints carts as "Technické vybavení – ostatní": one table, counts added up', async () => {
    const created = await Promise.all(
      ['hand_truck', 'roll_container'].map(async (presetKey) => {
        const res = await api('POST', '/api/equipment-types', {
          presetKey,
          name: `Vozík ${presetKey}`,
        });
        expect(res.statusCode, res.body).toBe(201);
        return res.json<{ id: string; name: string; protocolCategory: string | null }>();
      }),
    );
    expect(created.map((t) => t.protocolCategory)).toEqual([
      'Technické vybavení – ostatní',
      'Technické vybavení – ostatní',
    ]);
    for (const [index, type] of created.entries()) {
      const res = await api('POST', '/api/items', {
        siteId,
        locationId: null,
        equipmentTypeId: type.id,
        itemNumber: null,
        designation: `VOZ-${index}`,
        fieldValues: {},
      });
      expect(res.statusCode, res.body).toBe(201);
    }
    const id = newId();
    await api('PUT', `/api/inspections/${id}`, {
      siteId,
      inspectionDate: '2026-11-03',
      equipmentTypeIds: created.map((t) => t.id),
    });
    const items = (await api('GET', `/api/inspections/${id}/items`)).json<{ id: string }[]>();
    for (const item of items)
      await api('PUT', `/api/inspections/${id}/results/${item.id}`, result('ok'));
    await api('PUT', `/api/inspections/${id}/checked-counts/${created[0]!.id}`, { count: 40 });

    const html = (
      await api('GET', `/api/inspections/${id}/protocol.html?items=defects&appendix=auto`)
    ).body;
    // No defect yet: no table, only the sentence with the total.
    expect(html).not.toContain('<table class="items">');
    // One count for the category (entered under its lead type, here the first by name).
    expect(html).toContain(
      'Technické vybavení – ostatní – zkontrolováno celkem 40 ks, v protokolu je uvedeno jen vybavení se závadou (0 ks).',
    );
    expect(html.match(/<div class="intro">/g)).toHaveLength(1);
    expect(html).toContain('kontrola mobilního vybavení pracovišť');

    // Under the category an item's description starts with its own type; an unfit defect's
    // note is its description only (ANO/NE says the rest).
    const cartItem = items[0]!;
    await api(
      'PUT',
      `/api/inspections/${id}/results/${cartItem.id}`,
      result('defect', { defectDescription: 'Vyosené kolečko', severity: 'red' }),
    );
    const listed = (await api('GET', `/api/inspections/${id}/protocol.html?items=defects`)).body;
    expect(listed).toMatch(/<td>(<strong>VOZ-\d<\/strong> )?Vozík (hand_truck|roll_container)/);
    expect(listed).toContain('<td>Vyosené kolečko</td>');
    // The defect card says what the item is (not in the shortest protocol).
    expect(listed).toMatch(/<div class="what">Vozík (hand_truck|roll_container)/);
    const shortest = (
      await api('GET', `/api/inspections/${id}/protocol.html?items=defects&size=shortest`)
    ).body;
    expect(shortest).not.toContain('class="what"');
    // One section under the category; the types' own names are not section titles.
    expect(listed).toContain('Technické vybavení se závadou – Technické vybavení – ostatní');
    expect(listed).not.toContain('se závadou – Vozík');
    expect(listed).not.toContain('Vyosené kolečko – nevyhovuje');

    // With ladders too: the workplace text, then a sentence about the ladders with their count
    // (kept as a placeholder for editing).
    const all = newId();
    await api('PUT', `/api/inspections/${all}`, { siteId, inspectionDate: '2026-11-03' });
    const mixed = `equipmentTypeIds=${created.map((t) => t.id).join(',')},${ladderTypeId}`;
    const mixedHtml = (await api('GET', `/api/inspections/${all}/protocol.html?${mixed}`)).body;
    expect(mixedHtml.match(/<div class="intro">/g)).toHaveLength(1);
    expect(mixedHtml).toContain('kontrola mobilního vybavení pracovišť');
    expect(mixedHtml).toMatch(
      /Na pracovištích dále byla provedena kontrola \d+ ks přenosných žebříků dle ČSN EN 131\./,
    );
    const allIntros = (await api('GET', `/api/inspections/${all}/protocol-intros?${mixed}`)).json<
      { key: string; text: string }[]
    >();
    expect(allIntros[0]!.key).toBe('all');
    expect(allIntros[0]!.text).toContain('{{pocet Žebřík}} ks přenosných žebříků');
    // A text that already speaks about the ladders gets no second sentence about them.
    await api('PUT', `/api/inspections/${all}/protocol-intros/${created[0]!.id}`, {
      text: 'Vozíky v Hale C1. Dále kontrola přenosných žebříků dle ČSN EN 131.',
    });
    const once = (await api('GET', `/api/inspections/${all}/protocol.html?${mixed}`)).body;
    expect(once).toContain('Vozíky v Hale C1.');
    expect(once).not.toContain('Na pracovištích dále byla provedena kontrola');
    // The protocol can leave the introduction out.
    const without = (await api('GET', `/api/inspections/${all}/protocol.html?${mixed}&intro=hide`))
      .body;
    expect(without).not.toContain('<div class="intro">');

    // One protocol for the category in the ZIP of protocols per type.
    const zip = await api('GET', `/api/inspections/${id}/protocols.zip`);
    expect(Object.keys(unzipSync(new Uint8Array(zip.rawPayload)))).toEqual([
      'protokol-Provozovna-Brno-2026-11-03-Technicke-vybaveni-ostatni.pdf',
    ]);
  }, 60_000);
});

describe('protocol texts and added findings', () => {
  it('edits the instructions for one protocol and adds findings with photos at the end', async () => {
    const { id } = await inspectionWithResults();
    const key = `instructions:${ladderTypeId}`;
    const entries = (await api('GET', `/api/inspections/${id}/protocol-intros`)).json<
      { kind: string; key: string; text: string; custom: boolean }[]
    >();
    const instructions = entries.find((e) => e.kind === 'instructions')!;
    expect(instructions.key).toBe(key);
    expect(instructions.text).toContain('Žebříky');
    expect(
      (
        await api('PUT', `/api/inspections/${id}/protocol-intros/${key}`, {
          text: '# Žebříky\n• Kontrola dle ČSN EN 131-2 provedena {{datum_kontroly}}.',
        })
      ).statusCode,
    ).toBe(204);
    const edited = (await api('GET', `/api/inspections/${id}/protocol.html`)).body;
    // The edited text, its placeholder filled in when printed.
    expect(edited).toMatch(/Kontrola dle ČSN EN 131-2 provedena \d{2}\/\d{2}\/\d{4}/);
    expect(edited).not.toContain('{{datum_kontroly}}');

    // A finding with a photo, printed after the defects; its photo not in Fotodokumentace.
    const findingId = newId();
    const saved = await api('PUT', `/api/inspections/${id}/findings/${findingId}`, {
      text: 'Na 12 vozících chybí brzda kolečka.',
    });
    expect(saved.statusCode, saved.body).toBe(200);
    const jpeg = await sharp({
      create: { width: 400, height: 300, channels: 3, background: '#00f' },
    })
      .jpeg()
      .toBuffer();
    const photo = await upload(
      `/api/photos/${newId()}`,
      { owner: 'inspection', inspectionId: id, purpose: 'finding', findingId },
      jpeg,
      'image/jpeg',
    );
    expect(photo.statusCode, photo.body).toBe(201);
    expect(photo.json().findingId).toBe(findingId);
    expect((await api('GET', `/api/inspections/${id}/findings`)).json()).toEqual([
      { id: findingId, text: 'Na 12 vozících chybí brzda kolečka.', sortOrder: 0 },
    ]);
    const html = (await api('GET', `/api/inspections/${id}/protocol.html`)).body;
    expect(html).toContain('Další zjištění (1)');
    expect(html).toContain('Na 12 vozících chybí brzda kolečka.');
    expect(html.indexOf('Další zjištění')).toBeGreaterThan(html.indexOf('Červené riziko'));
    expect(html).not.toContain('Fotodokumentace');
    const docx = await api('GET', `/api/inspections/${id}/protocol.docx`);
    const xml = strFromU8(unzipSync(new Uint8Array(docx.rawPayload))['word/document.xml']!);
    expect(xml).toContain('Na 12 vozících chybí brzda kolečka.');

    // Deleting the finding takes its photo along.
    await api('DELETE', `/api/inspections/${id}/findings/${findingId}`);
    expect((await api('GET', `/api/inspections/${id}/findings`)).json()).toEqual([]);
    expect((await api('GET', `/api/photos?inspectionId=${id}`)).json()).toEqual([]);
    await api('POST', `/api/inspections/${id}/close`, {});
    expect(
      errorCode(await api('PUT', `/api/inspections/${id}/findings/${newId()}`, { text: 'x' })),
    ).toBe('inspection_closed');
  }, 60_000);
});

describe('defect bubbles and preliminary items', () => {
  it('prints serious bubbles red and non-blocking headings black; lists preliminary items', async () => {
    const { id, items } = await inspectionWithResults();
    const saved = await api('PUT', `/api/inspections/${id}/results/${items[0]!.id}`, {
      ...result('defect', { severity: 'amber' }),
      defectParts: [
        { text: 'Ohnutý nosník', severe: true },
        { text: 'chybí štítek', severe: false },
      ],
    });
    expect(saved.statusCode, saved.body).toBe(200);
    // The text is made of the bubbles (exports, history).
    expect(saved.json().defectDescription).toBe('Ohnutý nosník, chybí štítek');
    const html = (await api('GET', `/api/inspections/${id}/protocol.html`)).body;
    expect(html).toContain('<span class="severe">Ohnutý nosník</span>, chybí štítek');
    // Red heading for the red risk, black for the yellow one.
    expect(html).toMatch(/<h2 class="sev">Červené riziko/);
    expect(html).toMatch(/<h2 class="sev calm">Žluté riziko/);

    // A preliminary item: in the list filter "K doplnění".
    const preliminary = await api('POST', '/api/items', {
      siteId,
      locationId: null,
      equipmentTypeId: ladderTypeId,
      itemNumber: null,
      designation: 'PRED-1',
      fieldValues: {},
      needsDetails: true,
    });
    expect(preliminary.statusCode, preliminary.body).toBe(201);
    expect(preliminary.json().needsDetails).toBe(true);
    const listed = (await api('GET', '/api/items?needsDetails=true')).json<{
      items: { designation: string }[];
    }>();
    expect(listed.items.map((i) => i.designation)).toEqual(['PRED-1']);
  }, 60_000);
});
