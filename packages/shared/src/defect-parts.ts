import { z } from 'zod';
import type { ChecklistItem } from './checklist.js';

/**
 * A part of a defect description written as a "bubble" (Enter after each): a serious one (the
 * reason to take the item out of operation, printed red) or a less serious one (black).
 */
export const defectPartSchema = z.object({
  text: z.string().trim().min(1).max(500),
  severe: z.boolean(),
});
export type DefectPart = z.infer<typeof defectPartSchema>;
export const defectPartsSchema = z.array(defectPartSchema).max(50);

/** The description as text ("Vyosené kolečko, vyvrácené tyče"): exports, history, older clients. */
export function joinDefectParts(parts: readonly DefectPart[]): string {
  return parts
    .map((p) => p.text.trim())
    .filter(Boolean)
    .join(', ');
}

/**
 * The parts of a defect: stored ones, else the text split at line breaks and commas (all less
 * serious), as written before the bubbles.
 */
export function defectPartsOf(
  description: string | null | undefined,
  parts?: readonly DefectPart[] | null,
): DefectPart[] {
  if (parts?.length) return parts.map((p) => ({ text: p.text, severe: p.severe }));
  return (description ?? '')
    .split(/\n|,\s+/)
    .map((text) => text.trim())
    .filter(Boolean)
    .map((text) => ({ text, severe: false }));
}

/**
 * ANO / NE of a check point: NE adds its defect text as a part (serious for a red point), ANO
 * takes it away again (ADR-0021).
 */
export function withCheckPart(
  parts: readonly DefectPart[],
  item: ChecklistItem,
  failed: boolean,
): DefectPart[] {
  const rest = parts.filter((p) => p.text.trim() !== item.defectText.trim());
  return failed ? [{ text: item.defectText, severe: item.severity === 'red' }, ...rest] : rest;
}
