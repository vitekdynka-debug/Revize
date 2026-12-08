import { describe, expect, it } from 'vitest';
import { defectPartsOf, joinDefectParts, withCheckPart } from './defect-parts.js';

describe('defect parts', () => {
  it('joins the parts into the description and splits older texts', () => {
    const parts = [
      { text: 'Vyosené kolečko', severe: true },
      { text: 'vyvrácené tyče', severe: false },
    ];
    expect(joinDefectParts(parts)).toBe('Vyosené kolečko, vyvrácené tyče');
    expect(defectPartsOf('ignored', parts)).toEqual(parts);
    expect(defectPartsOf('Prasklá příčka, chybí patka\nŠtítek')).toEqual([
      { text: 'Prasklá příčka', severe: false },
      { text: 'chybí patka', severe: false },
      { text: 'Štítek', severe: false },
    ]);
    expect(defectPartsOf(null)).toEqual([]);
  });

  it('adds a failed check point as a part (serious for a red point) and removes it on ANO', () => {
    const anchor = {
      key: 'anchor',
      label: 'Kotvení',
      defectText: 'Chybí kotvení',
      severity: 'red' as const,
    };
    const parts = withCheckPart([{ text: 'Ohnutý nosník', severe: false }], anchor, true);
    expect(parts).toEqual([
      { text: 'Chybí kotvení', severe: true },
      { text: 'Ohnutý nosník', severe: false },
    ]);
    expect(withCheckPart(parts, anchor, false)).toEqual([{ text: 'Ohnutý nosník', severe: false }]);
  });
});
