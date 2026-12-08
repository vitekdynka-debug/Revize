import { formatDate } from './dates.js';
import { z } from 'zod';

/**
 * Configurable fields of an equipment type (ADR-0006). The definition is stored on
 * `equipment_type.field_definitions`; item values live in `item.field_values` (JSONB) and are
 * validated by the schema built here – on the client, in the API and in the import.
 */
export const FIELD_KINDS = [
  'text',
  'number',
  'integer',
  'date',
  'boolean',
  'select',
  'multiselect',
] as const;
export type FieldKind = (typeof FIELD_KINDS)[number];

export const FIELD_KIND_LABELS: Record<FieldKind, string> = {
  text: 'Text',
  number: 'Číslo',
  integer: 'Celé číslo',
  date: 'Datum',
  boolean: 'Ano/ne',
  select: 'Výběr z číselníku',
  multiselect: 'Více hodnot z číselníku',
};

/** Field keys are stable identifiers inside the JSONB values; they never change once created. */
export const fieldKeySchema = z
  .string()
  .regex(/^[a-z][a-z0-9_]{0,39}$/, 'Klíč: malá písmena, číslice a _, začíná písmenem');

export const fieldDefinitionSchema = z
  .object({
    key: fieldKeySchema,
    label: z.string().trim().min(1).max(100),
    kind: z.enum(FIELD_KINDS),
    required: z.boolean().default(false),
    /** Allowed values for select/multiselect. */
    options: z.array(z.string().trim().min(1).max(100)).max(200).default([]),
    /** Offered values for text fields (e.g. common manufacturers); any other text is allowed. */
    suggestions: z.array(z.string().trim().min(1).max(100)).max(200).default([]),
    /** Help text shown under the field. */
    help: z.string().trim().max(300).optional(),
    unit: z.string().trim().max(20).optional(),
    order: z.number().int().min(0),
    /** Archived fields are hidden in forms but their stored values are kept. */
    archived: z.boolean().default(false),
    /**
     * Numeric field prefilled with the product of other numeric fields (e.g. bay load = level
     * load × levels). Only a prefill: the value can be overwritten (`applyDefaultProducts`).
     */
    defaultProduct: z.array(fieldKeySchema).min(2).max(4).optional(),
  })
  .superRefine((field, ctx) => {
    const needsOptions = field.kind === 'select' || field.kind === 'multiselect';
    if (needsOptions && field.options.length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['options'],
        message: 'Číselník musí mít aspoň jednu hodnotu',
      });
    }
    if (new Set(field.options).size !== field.options.length) {
      ctx.addIssue({ code: 'custom', path: ['options'], message: 'Hodnoty číselníku se opakují' });
    }
  });

export type FieldDefinition = z.output<typeof fieldDefinitionSchema>;

export const fieldDefinitionsSchema = z
  .array(fieldDefinitionSchema)
  .max(100)
  .superRefine((fields, ctx) => {
    const seen = new Set<string>();
    fields.forEach((field, index) => {
      if (seen.has(field.key)) {
        ctx.addIssue({
          code: 'custom',
          path: [index, 'key'],
          message: `Duplicitní klíč „${field.key}“`,
        });
      }
      seen.add(field.key);
    });
    const numeric = new Map(
      fields.map((f) => [f.key, f.kind === 'number' || f.kind === 'integer'] as const),
    );
    fields.forEach((field, index) => {
      if (!field.defaultProduct) return;
      const path = [index, 'defaultProduct'];
      if (!numeric.get(field.key)) {
        ctx.addIssue({
          code: 'custom',
          path,
          message: 'Součin lze předvyplnit jen do číselného pole',
        });
      }
      for (const key of field.defaultProduct) {
        if (key === field.key || !numeric.get(key)) {
          ctx.addIssue({
            code: 'custom',
            path,
            message: `Pole „${key}“ není jiné číselné pole typu`,
          });
        }
      }
    });
  });

function productOf(field: FieldDefinition, values: Record<string, unknown>): number | null {
  if (!field.defaultProduct) return null;
  let product = 1;
  for (const key of field.defaultProduct) {
    const value = values[key];
    if (typeof value !== 'number' || !Number.isFinite(value)) return null;
    product *= value;
  }
  return field.kind === 'integer' ? Math.round(product) : product;
}

/**
 * Prefills fields with `defaultProduct` (bay load = level load × levels). A field is filled when
 * it is empty, or when it still holds the product of the `previous` values – i.e. nobody has
 * overwritten the prefill yet. A value typed in by hand (e.g. a lower load from the sign) stays.
 */
export function applyDefaultProducts(
  definitions: readonly FieldDefinition[],
  values: Record<string, unknown>,
  previous?: Record<string, unknown>,
): Record<string, unknown> {
  let next = values;
  for (const field of definitions) {
    if (!field.defaultProduct || field.archived) continue;
    const product = productOf(field, next);
    if (product === null) continue;
    const current = next[field.key];
    const wasPrefill = previous !== undefined && current === productOf(field, previous);
    if ((isEmpty(current) || wasPrefill) && current !== product) {
      next = { ...next, [field.key]: product };
    }
  }
  return next;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function valueSchema(field: FieldDefinition): z.ZodType {
  switch (field.kind) {
    case 'text':
      return z.string().trim().max(2000);
    case 'number':
      return z.number().finite();
    case 'integer':
      return z.number().int();
    case 'date':
      return z
        .string()
        .regex(ISO_DATE, 'Datum ve formátu RRRR-MM-DD')
        .refine((value) => !Number.isNaN(Date.parse(value)), 'Neplatné datum');
    case 'boolean':
      return z.boolean();
    case 'select':
      return z.enum(field.options as [string, ...string[]]);
    case 'multiselect':
      return z.array(z.enum(field.options as [string, ...string[]]));
  }
}

const isEmpty = (value: unknown) =>
  value === undefined ||
  value === null ||
  value === '' ||
  (Array.isArray(value) && value.length === 0);

/**
 * Builds the validator for `item.field_values`. Empty values (`''`, `null`, `[]`) of optional
 * fields are dropped. Values of archived fields are preserved untouched; unknown keys are
 * rejected so that typos in imports do not silently disappear.
 */
/**
 * `allowMissing`: required fields may stay empty (the item is saved, `missingRequiredFields`
 * names what is missing); the given values are still checked.
 */
export function buildFieldValuesSchema(
  definitions: readonly FieldDefinition[],
  options: { allowMissing?: boolean } = {},
) {
  const active = definitions.filter((field) => !field.archived);
  const archivedKeys = new Set(definitions.filter((f) => f.archived).map((f) => f.key));

  return z.record(z.string(), z.unknown()).transform((input, ctx) => {
    const output: Record<string, unknown> = {};
    for (const key of Object.keys(input)) {
      if (archivedKeys.has(key)) output[key] = input[key];
      else if (!active.some((field) => field.key === key)) {
        ctx.addIssue({ code: 'custom', path: [key], message: `Neznámé pole „${key}“` });
      }
    }
    for (const field of active) {
      const value = input[field.key];
      if (isEmpty(value)) {
        if (field.required && !options.allowMissing) {
          ctx.addIssue({
            code: 'custom',
            path: [field.key],
            message: `Pole „${field.label}“ je povinné`,
          });
        }
        continue;
      }
      const parsed = valueSchema(field).safeParse(value);
      if (parsed.success) output[field.key] = parsed.data;
      else {
        for (const issue of parsed.error.issues) {
          ctx.addIssue({
            code: 'custom',
            path: [field.key, ...issue.path],
            message: issue.message,
          });
        }
      }
    }
    return output;
  });
}

/** Labels of the required (not archived) fields without a value: the item is incomplete. */
export function missingRequiredFields(
  definitions: readonly FieldDefinition[],
  values: Readonly<Record<string, unknown>>,
): string[] {
  return definitions
    .filter((f) => f.required && !f.archived && isEmpty(values[f.key]))
    .sort((a, b) => a.order - b.order)
    .map((f) => f.label);
}

/** A year ("Rok výroby"): printed as 2003, not with a thousands space (2 003). */
export function isYearField(field: Pick<FieldDefinition, 'key' | 'label'>): boolean {
  return field.key === 'year' || /(^|\s)rok(\s|$)/i.test(field.label);
}

/** A number of a field as text: grouped by thousands ("2 200"), years not ("2003"). */
export function formatFieldNumber(
  field: Pick<FieldDefinition, 'key' | 'label'>,
  value: number,
): string {
  return isYearField(field) ? String(value) : value.toLocaleString('cs-CZ');
}

function formatFieldValue(field: FieldDefinition, value: unknown): string {
  if (typeof value === 'boolean') return value ? 'ano' : 'ne';
  if (Array.isArray(value)) return value.join(', ');
  if (field.kind === 'date' && typeof value === 'string') return formatDate(value.slice(0, 10));
  const text = typeof value === 'number' ? formatFieldNumber(field, value) : String(value);
  return field.unit ? `${text} ${field.unit}` : text;
}

/** Label/value pairs of an item's fields in definition order; empty values are left out. */
export function displayFields(
  definitions: readonly FieldDefinition[],
  values: Record<string, unknown>,
): { label: string; value: string }[] {
  return [...definitions]
    .filter((field) => !field.archived)
    .sort((a, b) => a.order - b.order)
    .flatMap((field) => {
      const value = values[field.key];
      if (value === undefined || value === null || value === '') return [];
      return [{ label: field.label, value: formatFieldValue(field, value) }];
    });
}

/**
 * How an item's type reads in lists: what tells the kind of the item before the type name →
 * "Příruční regál", "Paletový regál", "Opěrný žebřík". The kind is the item's "typové
 * označení" (a field labelled so, e.g. "Systém / typové označení"), else the value of the type's
 * first select field that tells the kind ("Typ regálu", "Druh"); without one, the type name.
 */
export function itemTypeLabel(
  type: { name: string; fieldDefinitions: readonly FieldDefinition[] } | undefined,
  values: Record<string, unknown>,
): string {
  if (!type) return '?';
  const active = type.fieldDefinitions.filter((f) => !f.archived).sort((a, b) => a.order - b.order);
  const valueOf = (field: FieldDefinition | undefined) => {
    const value = field ? values[field.key] : null;
    return typeof value === 'string' ? value.trim() : '';
  };
  const kind =
    valueOf(active.find((f) => /typov[éeý]\s+označení/i.test(f.label))) ||
    valueOf(active.find((f) => f.kind === 'select' && /^(typ|druh)\b/i.test(f.label)));
  // "Podtyp" follows the name: "Ruční vozík" + "na deskový materiál".
  const subtype = valueOf(active.find((f) => /^pod\s*typ/i.test(f.label.trim())));
  const base = kindAndName(type.name, kind);
  if (!subtype || base.toLocaleLowerCase('cs').includes(subtype.toLocaleLowerCase('cs'))) {
    return base;
  }
  // "S opěrnými tyčemi" reads on after the name: "Ruční vozík s opěrnými tyčemi" (not "VZV…").
  const first = subtype.charAt(0);
  const rest = subtype.slice(1);
  const joined =
    rest && rest.charAt(0) === rest.charAt(0).toLocaleLowerCase('cs')
      ? first.toLocaleLowerCase('cs') + rest
      : subtype;
  return `${base} ${joined}`;
}

function kindAndName(typeName: string, kind: string): string {
  if (!kind) return typeName;
  const name = typeName.trim();
  const lowerKind = kind.toLocaleLowerCase('cs');
  const lowerName = name.toLocaleLowerCase('cs');
  const capitalized = kind.charAt(0).toLocaleUpperCase('cs') + kind.slice(1);
  // "Paletový" + "Regál" → "Paletový regál"; a name already containing the kind stays as it is,
  // a kind already containing the name ("Policový regál" from an older merge) too.
  if (lowerName.includes(lowerKind)) return name;
  if (lowerKind.includes(lowerName)) return capitalized;
  const rest = name.charAt(0).toLocaleLowerCase('cs') + name.slice(1);
  return `${capitalized} ${rest}`;
}
