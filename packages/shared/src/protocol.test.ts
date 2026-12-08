import { describe, expect, it } from 'vitest';
import {
  EQUIPMENT_TYPE_PRESETS,
  countPlaceholder,
  fillProtocolTemplate,
  protocolCategories,
} from './equipment-presets.js';
import {
  checkDays,
  inspectionDaysText,
  projectedNextInspection,
  addMonths,
  certificationLines,
  inspectionIntervalOf,
  nextInspectionDateOf,
  placeOf,
  checkDayOf,
  combinedIntroTemplate,
  defectsOnlyNotes,
  appendixTitle,
  parseProtocolText,
  protocolItemTitle,
  protocolPageHeader,
  protocolTextHtml,
  renderProtocolHtml,
  type ProtocolData,
} from './protocol.js';

describe('protocol text and dates', () => {
  it('adds months and clamps the day to the end of the month', () => {
    expect(addMonths('2026-11-03', 12)).toBe('2027-11-03');
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2027-12-31', 2)).toBe('2028-02-29');
    expect(addMonths('2026-05-15', -6)).toBe('2025-11-15');
  });
  it('uses the inspection-wide next date, otherwise the type interval', () => {
    expect(nextInspectionDateOf('2026-11-03', 12, null)).toBe('2027-11-03');
    expect(nextInspectionDateOf('2026-11-03', 12, '2027-06-30')).toBe('2027-06-30');
  });

  it('prints the authorization for the types of the protocol', () => {
    const types = [
      { id: 'a', name: 'Vázací prostředky' },
      { id: 'b', name: 'Regál' },
    ];
    expect(certificationLines('Obecné č. 1', {}, types)).toEqual(['Obecné č. 1']);
    expect(certificationLines('', { a: 'VP 12/2025' }, [types[0]!])).toEqual(['VP 12/2025']);
    expect(certificationLines('Obecné č. 1', { a: 'VP 12/2025' }, types)).toEqual([
      'Vázací prostředky: VP 12/2025',
      'Obecné č. 1',
    ]);
    expect(certificationLines('', { a: 'VP', b: 'OK' }, types)).toEqual([
      'Vázací prostředky: VP',
      'Regál: OK',
    ]);
    expect(certificationLines('', {}, types)).toEqual([]);
  });

  it('takes the interval of the item, else the nearest location, the site, the type', () => {
    expect(inspectionIntervalOf(6, [3, 9], 24, 12)).toBe(6);
    expect(inspectionIntervalOf(null, [null, 9], 24, 12)).toBe(9);
    expect(inspectionIntervalOf(null, [], 24, 12)).toBe(24);
    expect(inspectionIntervalOf(undefined, [null], null, 12)).toBe(12);
  });
});

describe('renderProtocolHtml', () => {
  const data: ProtocolData = {
    number: '2026-11-03/1a2b3c4d',
    final: false,
    company: {
      name: 'Revize <Novák>',
      companyId: '12345678',
      address: 'Hlavní 1, Brno',
      phone: '',
      email: 'info@revize.cz',
      web: '',
      logo: null,
      footer: 'Protokol je platný bez razítka.',
      certification: 'Osvědčení č. 12/2025',
      issueDate: '01.10.2026',
      version: '1',
      pageFooter: 'BOZP • PO • REVIZE',
    },
    customer: { name: 'Sklad s.r.o.', companyId: null, address: null },
    site: { name: 'Hala Brno', address: null },
    inspectionDate: '2026-11-03',
    nextInspectionDate: '2027-11-03',
    inspectors: ['Jan Technik'],
    leadInspector: 'Jan Technik',
    note: null,
    sections: [
      {
        typeName: 'Žebřík',
        text: '# Žebříky\n• Kontrola zahrnuje:\n  • vizuální kontrolu,\n  • zkoušku stability.',
        items: [
          {
            itemNumber: '10001',
            location: 'Hala A › Řada 1',
            details: 'Alve',
            outcome: 'ok',
            defectDescription: null,
            photos: [],
          },
          {
            itemNumber: '10002',
            location: 'Hala A › Řada 1',
            details: 'Krause',
            outcome: 'red',
            defectDescription: 'Prasklá štěřina',
            photos: ['data:image/jpeg;base64,AAAA'],
          },
          {
            itemNumber: '10003',
            location: 'Hala B',
            details: 'Hailo',
            outcome: 'amber',
            defectDescription: 'Chybí patka',
            photos: [],
          },
          {
            itemNumber: '4001',
            location: 'Hala C',
            details: '',
            outcome: 'unchecked',
            defectDescription: null,
            photos: [],
          },
        ],
      },
    ],
    overviewPhotos: [],
    generatedAt: '2026-11-03T10:00:00Z',
  };

  it('renders the form: details, ANO/NE table, signatures, texts, defects; escapes text', () => {
    const html = renderProtocolHtml(data);
    expect(html).toContain('Revize &lt;Novák&gt;, Hlavní 1, Brno, IČ: 12345678');
    expect(html).not.toContain('Revize <Novák>');
    expect(html).toContain('PŘEDBĚŽNÝ PROTOKOL');
    expect(html).toContain('<td class="grey">Kontrola provedena dne</td><td>03/11/2026</td>');
    expect(html).toContain('Následnou kontrolu provést nejpozději do</td><td>03/11/2027</td>');
    // "nehodící se škrtněte": OK strikes NE, a defect strikes ANO, unchecked strikes nothing.
    expect(html).toContain('<td class="c-yn">ANO</td><td class="c-yn struck">NE</td><td></td>');
    expect(html).toContain('<td class="c-yn struck">ANO</td><td class="c-yn">NE</td><td>Prasklá');
    expect(html).toContain(
      '<td class="c-yn">ANO</td><td class="c-yn">NE</td><td>Nezkontrolováno</td>',
    );
    expect(html).toContain('Žluté riziko');
    expect(html).toContain('Pokyny k provádění kontrol</h2><div class="texts"><h3>Žebříky</h3>');
    expect(html).toContain('<li>Kontrola zahrnuje:<ul><li>vizuální kontrolu,</li>');
    expect(html).toContain('Za odstranění případných závad odpovídá provozovatel.');
    expect(html).toContain('Osvědčení č. 12/2025');
    expect(html).toContain('BOZP • PO • REVIZE');
    // Defects on their own pages: serious (red) first, then the others.
    // Defects by severity (red first), then by workplace, the risk explained once per group.
    expect(html.indexOf('Červené riziko (1)')).toBeGreaterThan(html.indexOf('photo-pages'));
    expect(html.indexOf('Červené riziko (1)')).toBeLessThan(html.indexOf('Žluté riziko (1)'));
    // The hall leads the card's title (cards of a severity flow in one grid).
    expect(html).not.toContain('class="place"');
    expect(html).toContain('<div class="t">Hala A · TZ: 10002 · Řada 1</div>');
    // "*nehodící se škrtněte" is the table's footer: it cannot end up alone on a page.
    expect(html).toContain(
      '<tfoot><tr><td class="foot" colspan="5">*nehodící se škrtněte</td></tr></tfoot>',
    );
    expect(html).toContain('<td>TZ: 10001</td>');
    expect(placeOf('Hala A › Řada 1 › Pozice 4')).toEqual({
      place: 'Hala A',
      rest: 'Řada 1 › Pozice 4',
    });
    expect(html).toContain('<img src="data:image/jpeg;base64,AAAA"');
  });
  it('says on a defect card what the item is, except in the shortest protocol', () => {
    expect(renderProtocolHtml(data)).toContain('<div class="what">Krause</div>');
    expect(renderProtocolHtml({ ...data, shortest: true })).not.toContain('class="what"');
  });

  it('omits the draft banner once closed and the page frame for the PDF renderer', () => {
    expect(renderProtocolHtml({ ...data, final: true })).not.toContain('PŘEDBĚŽNÝ PROTOKOL');
    expect(renderProtocolHtml(data, { pageFrame: false })).not.toContain('class="ph"');
    expect(protocolPageHeader(data)).toContain('<span class="pageNumber"></span> z');
  });
  it('prints a text shared by several types once', () => {
    const twice = {
      ...data,
      sections: [data.sections[0]!, { ...data.sections[0]!, typeName: 'Jiný' }],
    };
    expect(renderProtocolHtml(twice).split('<h3>Žebříky</h3>')).toHaveLength(2);
  });
});

describe('protocolTextHtml', () => {
  it('renders headings, items, sub-items, continued lines and paragraphs', () => {
    expect(protocolTextHtml('# Regály\n• první\n  pokračuje\n  - pod\n\nOdstavec\nřádek')).toBe(
      '<h3>Regály</h3><ul><li>první pokračuje<ul><li>pod</li></ul></li></ul><p>Odstavec<br>řádek</p>',
    );
  });
  it('renders every preset text with its heading and list', () => {
    for (const preset of EQUIPMENT_TYPE_PRESETS) {
      const html = protocolTextHtml(preset.protocolTemplate);
      expect(html, preset.key).toMatch(/^<h3>.+<\/h3><ul><li>.+<ul><li>/);
    }
  });
});

describe('dates of the check', () => {
  it('lists every day an item was checked on (Czech time), else the inspection date', () => {
    const at = (checkedAt: string) => ({ result: { checkedAt } });
    expect(
      checkDays(
        [at('2026-11-13T09:00:00Z'), at('2026-11-12T23:30:00Z'), { result: null }],
        '2026-11-12',
      ),
    ).toEqual(['2026-11-13']);
    expect(
      checkDays([at('2026-11-12T08:00:00Z'), at('2026-11-14T08:00:00Z')], '2026-11-12'),
    ).toEqual(['2026-11-12', '2026-11-14']);
    expect(checkDays([{ result: null }], '2026-11-12')).toEqual(['2026-11-12']);
    expect(
      inspectionDaysText({
        inspectionDate: '2026-11-12',
        inspectionDays: ['2026-11-12', '2026-11-14'],
      }),
    ).toBe('12/11/2026, 14/11/2026');
  });

  it('projects the next inspection before closing', () => {
    const open = { status: 'open', inspectionDate: '2026-11-12' };
    const checked = { result: {}, intervalMonths: 12, nextInspectionDate: '2025-11-01' };
    expect(projectedNextInspection(checked, open)).toBe('2027-11-12');
    // Unchecked: what it had; closed: what closing wrote.
    expect(projectedNextInspection({ ...checked, result: null }, open)).toBe('2025-11-01');
    expect(projectedNextInspection(checked, { ...open, status: 'closed' })).toBe('2025-11-01');
  });
});

describe('protocolItemTitle', () => {
  it('names an item by number, designation, else its own type', () => {
    expect(protocolItemTitle({ itemNumber: '10001', designation: 'A', typeLabel: 'Žebřík' })).toBe(
      'TZ: 10001',
    );
    expect(protocolItemTitle({ itemNumber: null, designation: 'R-1', typeLabel: 'Regál' })).toBe(
      'R-1',
    );
    expect(
      protocolItemTitle({
        itemNumber: null,
        designation: null,
        typeLabel: 'Ruční vozík na deskový materiál',
      }),
    ).toBe('Ruční vozík na deskový materiál');
  });
});

describe('label photo and only defective equipment', () => {
  it('puts the label photos where {{foto_nalepky}} stands on its own line', () => {
    const text = 'Označeno nálepkou:\n\n{{foto_nalepky}}\n\nOstatní neoznačeno.';
    expect(parseProtocolText(text).map((b) => b.kind)).toEqual(['p', 'img', 'p']);
    expect(protocolTextHtml(text, ['data:image/jpeg;base64,AA'])).toContain(
      '<div class="label-photos"><img src="data:image/jpeg;base64,AA"',
    );
    // No label photo: nothing is printed in its place.
    expect(protocolTextHtml(text)).not.toContain('label-photos');
  });

  it('says how many pieces were checked and that only defects are listed', () => {
    const sections = [{ typeName: 'Ruční vozík', text: '', items: [], checkedCount: 199 }];
    expect(defectsOnlyNotes({ defectsOnly: true, sections })).toEqual([
      'Ruční vozík – zkontrolováno celkem 199 ks, v protokolu je uvedeno jen vybavení se závadou (0 ks).',
    ]);
    expect(defectsOnlyNotes({ defectsOnly: false, sections })).toEqual([]);
    expect(appendixTitle({ defectsOnly: true })).toBe(
      'Příloha 1 – tabulka kontrolovaného vybavení, které vykazovalo závady',
    );
  });
});

describe('combinedIntroTemplate', () => {
  it('lists the types with counts once, the label photo only when wanted', () => {
    const text = combinedIntroTemplate(
      [
        { name: 'Regál', count: 12 },
        { name: 'Žebřík', count: 5 },
      ],
      true,
    );
    const blocks = parseProtocolText(text);
    // {{pracoviste}} becomes a list only once filled in.
    expect(blocks.map((b) => b.kind)).toEqual(['p', 'ul', 'p', 'p', 'img']);
    expect(blocks[1]).toEqual({
      kind: 'ul',
      items: [
        { text: 'Regál – 12 ks', sub: [] },
        { text: 'Žebřík – 5 ks', sub: [] },
      ],
    });
    expect(combinedIntroTemplate([{ name: 'Regál', count: 1 }], false)).not.toContain(
      'foto_nalepky',
    );
  });
});

describe('category counts in texts', () => {
  it('fills the count of one category and groups types by category', () => {
    const values = { [countPlaceholder('Žebřík')]: '2', datum_kontroly: '25/11/2026' };
    expect(fillProtocolTemplate('Dne {{datum_kontroly}}: {{pocet Žebřík}} ks, {{x}}', values)).toBe(
      'Dne 25/11/2026: 2 ks, {{x}}',
    );
    const groups = protocolCategories([
      { id: 'a', name: 'Ruční vozík', protocolCategory: 'Technické vybavení – ostatní' },
      { id: 'b', name: 'Technické vybavení – ostatní', protocolCategory: null },
      { id: 'c', name: 'Žebřík', protocolCategory: null },
    ]);
    expect(groups.map((g) => [g.category, g.lead.id, g.types.map((t) => t.id)])).toEqual([
      ['Technické vybavení – ostatní', 'b', ['a', 'b']],
      ['Žebřík', 'c', ['c']],
    ]);
  });
});

describe('next inspection from the day of the check', () => {
  it('counts from the day the item was checked, else the inspection date', () => {
    expect(checkDayOf('2026-11-29', '2026-12-07T09:30:00.000Z')).toBe('2026-12-07');
    expect(checkDayOf('2026-11-29', null)).toBe('2026-11-29');
    expect(
      projectedNextInspection(
        {
          result: { checkedAt: '2026-12-07T09:30:00.000Z' },
          intervalMonths: 12,
          nextInspectionDate: null,
        },
        { status: 'open', inspectionDate: '2026-11-29' },
      ),
    ).toBe('2027-12-07');
  });
});
