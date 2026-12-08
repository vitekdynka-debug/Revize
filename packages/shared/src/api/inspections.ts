import { z } from 'zod';
import { ITEM_STATUSES } from './master-data.js';
import { checksSchema } from '../checklist.js';
import { defectPartsSchema } from '../defect-parts.js';
import { idSchema, isoDateTimeSchema } from './common.js';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Datum ve formátu RRRR-MM-DD');

export const INSPECTION_STATUSES = ['open', 'closed'] as const;
export type InspectionStatus = (typeof INSPECTION_STATUSES)[number];

/** Fixed outcomes (ADR-0011); "out of service" is a defect with `takenOutOfService`. */
export const OUTCOMES = ['ok', 'defect'] as const;
export type Outcome = (typeof OUTCOMES)[number];

/**
 * Defect severity, traffic light of ČSN EN 15635: green = monitor, amber = repair soon,
 * red = unload and take out of service at once.
 */
export const SEVERITIES = ['green', 'amber', 'red'] as const;
export type Severity = (typeof SEVERITIES)[number];

export const inspectionProgressSchema = z.object({
  /** Items of the site in the inspection's scope (not retired). */
  total: z.number().int(),
  checked: z.number().int(),
  ok: z.number().int(),
  defect: z.number().int(),
  outOfService: z.number().int(),
});
export type InspectionProgress = z.infer<typeof inspectionProgressSchema>;

export const inspectionSchema = z.object({
  id: idSchema,
  customerId: idSchema,
  customerName: z.string(),
  siteId: idSchema,
  siteName: z.string(),
  leadInspectorId: idSchema,
  leadInspectorName: z.string(),
  inspectors: z.array(z.object({ id: idSchema, displayName: z.string() })),
  /** Empty = all equipment types. */
  equipmentTypeIds: z.array(idSchema),
  inspectionDate: z.string(),
  nextInspectionDate: z.string().nullable(),
  status: z.enum(INSPECTION_STATUSES),
  note: z.string().nullable(),
  /**
   * Pieces checked per equipment type (`{typeId: count}`), entered where only defective
   * equipment is recorded; a type not listed = its items with a result.
   */
  checkedCounts: z.record(z.string(), z.number().int()),
  progress: inspectionProgressSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
  version: z.number().int(),
});
export type Inspection = z.infer<typeof inspectionSchema>;

/** `PUT /inspections/:id` with a client id: starting twice returns the same inspection. */
export const startInspectionSchema = z.object({
  siteId: idSchema,
  inspectionDate: isoDate,
  equipmentTypeIds: z.array(idSchema).max(100).default([]),
  note: z.string().trim().max(2000).optional(),
});

export const listInspectionsQuerySchema = z.object({
  status: z.enum(INSPECTION_STATUSES).optional(),
  siteId: idSchema.optional(),
  customerId: idSchema.optional(),
});

export const inspectionResultSchema = z.object({
  id: idSchema,
  itemId: idSchema,
  outcome: z.enum(OUTCOMES),
  defectDescription: z.string().nullable(),
  /** The description as bubbles (serious ones red in the protocol); null = text only. */
  defectParts: defectPartsSchema.nullable(),
  takenOutOfService: z.boolean(),
  severity: z.enum(SEVERITIES).nullable(),
  /** Minor defects can be left out of the protocol (red ones are always in it). */
  includeInProtocol: z.boolean(),
  /** The defect photos are printed in the protocol (can be switched off in the field or office). */
  photosInProtocol: z.boolean(),
  /** Answers of the type's check points (ADR-0021): true = ANO, false = NE. */
  checks: checksSchema,
  /** When the item was checked (first recording); kept by later changes. */
  checkedAt: z.string(),
  recordedAt: z.string(),
  recordedBy: idSchema,
  recordedByName: z.string(),
  photoCount: z.number().int(),
  version: z.number().int(),
});
export type InspectionResult = z.infer<typeof inspectionResultSchema>;

/** One row of the technician's working list: the item and its result in this inspection. */
export const inspectionItemSchema = z.object({
  id: idSchema,
  /** Null: no číslo TZ (ADR-0020). */
  itemNumber: z.string().nullable(),
  designation: z.string().nullable(),
  qrCode: z.string().nullable(),
  equipmentTypeId: idSchema,
  locationId: idSchema.nullable(),
  locationPath: z.array(z.string()),
  fieldValues: z.record(z.string(), z.unknown()),
  status: z.enum(ITEM_STATUSES),
  nextInspectionDate: z.string().nullable(),
  /** Photos of the item itself (nameplate, overview), kept across inspections. */
  itemPhotoCount: z.number().int(),
  /** Preliminary item: the office fills in its details from the photos. */
  needsDetails: z.boolean(),
  /** The interval that applies (item → location → site → type, `inspectionIntervalOf`). */
  intervalMonths: z.number().int(),
  result: inspectionResultSchema.nullable(),
});
export type InspectionItem = z.infer<typeof inspectionItemSchema>;

/**
 * `PUT /inspections/:id/results/:itemId`. Idempotent; when two technicians record the same item
 * the result with the later `recordedAt` (device time) wins (ADR-0004).
 */
export const recordResultSchema = z
  .object({
    id: idSchema,
    outcome: z.enum(OUTCOMES),
    defectDescription: z.string().trim().max(2000).nullable().default(null),
    /** The description as bubbles; when given, `defectDescription` is made of them. */
    defectParts: defectPartsSchema.optional(),
    /** Required for defects; older clients send only `takenOutOfService` (= red, else amber). */
    severity: z.enum(SEVERITIES).nullable().optional(),
    takenOutOfService: z.boolean().default(false),
    includeInProtocol: z.boolean().default(true),
    photosInProtocol: z.boolean().default(true),
    /** Answers of the check points; omitted (older clients, office edits) = kept as they are. */
    checks: checksSchema.optional(),
    /** Office: the change also moves the date of the check to `recordedAt` (asked, default no). */
    restampCheckedAt: z.boolean().optional(),
    recordedAt: isoDateTimeSchema,
  })
  .superRefine((value, ctx) => {
    if (value.outcome === 'defect' && !value.defectDescription && !value.defectParts?.length) {
      ctx.addIssue({
        code: 'custom',
        path: ['defectDescription'],
        message: 'Popište závadu',
      });
    }
    if (value.outcome === 'ok' && (value.takenOutOfService || value.severity)) {
      ctx.addIssue({
        code: 'custom',
        path: ['severity'],
        message: 'Závažnost a vyřazení z provozu patří jen k závadě',
      });
    }
  })
  .transform((value) => {
    if (value.outcome === 'ok') {
      return {
        ...value,
        severity: null,
        takenOutOfService: false,
        includeInProtocol: true,
        photosInProtocol: true,
      };
    }
    const severity: Severity = value.severity ?? (value.takenOutOfService ? 'red' : 'amber');
    // Red means out of service and always appears in the protocol.
    return {
      ...value,
      severity,
      takenOutOfService: severity === 'red',
      includeInProtocol: severity === 'red' || value.includeInProtocol,
    };
  });
export type RecordResultInput = z.input<typeof recordResultSchema>;

/**
 * `PUT /photos/:id/owner` (office): move a photo between the item (nameplate, overview) and the
 * defect of the item in an inspection.
 */
export const movePhotoSchema = z.object({
  owner: z.enum(['item', 'result']),
  /** The inspection whose result gets the photo (owner `result`). */
  inspectionId: idSchema.optional(),
});

/** `PUT /inspections/:id/checked-counts/:equipmentTypeId`: null = count the items with a result. */
export const checkedCountSchema = z.object({
  count: z.number().int().min(0).max(1_000_000).nullable(),
});

/** `PUT /inspections/:id/protocol-intros/:equipmentTypeId`: null = the text of the type again. */
export const protocolIntroSchema = z.object({ text: z.string().max(20_000).nullable() });
/** `GET /inspections/:id/protocol-intros`: the introductions as this protocol prints them. */
export const protocolIntroEntrySchema = z.object({
  /** `intro`: the text after the dates; `instructions`: "Pokyny k provádění kontrol" of a type. */
  kind: z.enum(['intro', 'instructions']),
  /** The equipment type (protocol of one type) or `all` (one text for several types). */
  key: z.string(),
  /** "Regál", or "všechny typy" for the common text. */
  typeName: z.string(),
  /** The edited text (placeholders still filled when printed) or the type's text, filled in. */
  text: z.string(),
  /** Edited for this inspection. */
  custom: z.boolean(),
});
export type ProtocolIntroEntry = z.infer<typeof protocolIntroEntrySchema>;

/**
 * Purposes of a photo of the inspection: `label` = the inspection sticker (`{{foto_nalepky}}`),
 * `finding` = a photo of an added finding (`findingId`).
 */
export const PHOTO_PURPOSES = ['label', 'finding'] as const;
export type PhotoPurpose = (typeof PHOTO_PURPOSES)[number];
/** `PUT /photos/:id/purpose`: a photo of the inspection becomes the label photo or not. */
export const photoPurposeSchema = z.object({ purpose: z.enum(['label']).nullable() });

/** A finding added to the end of the protocol's defects ("Další zjištění"). */
export const inspectionFindingSchema = z.object({
  id: idSchema,
  text: z.string(),
  sortOrder: z.number().int(),
});
export type InspectionFinding = z.infer<typeof inspectionFindingSchema>;
/** `PUT /inspections/:id/findings/:findingId` (client id; the same text twice changes nothing). */
export const saveFindingSchema = z.object({ text: z.string().trim().max(5000) });

/** `PUT /inspections/:id/results/:itemId/photos-in-protocol` (office): print the photos or not. */
export const photosInProtocolSchema = z.object({ photosInProtocol: z.boolean() });

export const PHOTO_OWNERS = ['item', 'result', 'inspection'] as const;
export type PhotoOwner = (typeof PHOTO_OWNERS)[number];

export const PHOTO_LIMITS = {
  maxBytes: 15 * 1024 * 1024,
  mimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
  thumbnailSize: 480,
  /**
   * Stored photos are at most this size (JPEG, longer side): enough for the protocol at 300 dpi
   * (5 cm ≈ 590 px) and for zooming in, without keeping 12 MPx phone originals (ADR-0007).
   */
  storedMaxSide: 1600,
  /** A smaller photo above this size is re-encoded too. */
  storedMaxBytes: 700 * 1024,
} as const;

/** Text fields of the multipart `PUT /photos/:id` (sent before the file). */
export const uploadPhotoFieldsSchema = z
  .object({
    owner: z.enum(PHOTO_OWNERS),
    itemId: idSchema.optional(),
    inspectionId: idSchema.optional(),
    takenAt: isoDateTimeSchema.optional(),
    caption: z.string().trim().max(500).optional(),
    /** Only for photos of the inspection: `label` = photo of the inspection sticker. */
    purpose: z.enum(PHOTO_PURPOSES).optional(),
    /** The added finding the photo belongs to (purpose `finding`). */
    findingId: idSchema.optional(),
  })
  .superRefine((value, ctx) => {
    const need = (key: 'itemId' | 'inspectionId') => {
      if (!value[key])
        ctx.addIssue({ code: 'custom', path: [key], message: 'Chybí vlastník fotky' });
    };
    if (value.owner === 'item') need('itemId');
    if (value.owner === 'result') {
      need('itemId');
      need('inspectionId');
    }
    if (value.owner === 'inspection') need('inspectionId');
    if (value.purpose && value.owner !== 'inspection')
      ctx.addIssue({ code: 'custom', path: ['purpose'], message: 'Jen u fotek kontroly' });
    if ((value.purpose === 'finding') !== Boolean(value.findingId))
      ctx.addIssue({ code: 'custom', path: ['findingId'], message: 'Chybí zjištění fotky' });
  });

export const photoSchema = z.object({
  id: idSchema,
  owner: z.enum(PHOTO_OWNERS),
  itemId: idSchema.nullable(),
  inspectionId: idSchema.nullable(),
  mimeType: z.string(),
  width: z.number().int().nullable(),
  height: z.number().int().nullable(),
  sizeBytes: z.number().int(),
  hasThumbnail: z.boolean(),
  takenAt: z.string().nullable(),
  caption: z.string().nullable(),
  purpose: z.enum(PHOTO_PURPOSES).nullable(),
  findingId: idSchema.nullable(),
  createdAt: z.string(),
});
export type Photo = z.infer<typeof photoSchema>;

/**
 * `GET /photos`: `itemId` → the item's own photos and its defect photos (only from
 * `inspectionId` when given); `inspectionId` alone → photos of the inspection as a whole.
 */
export const listPhotosQuerySchema = z
  .object({ itemId: idSchema.optional(), inspectionId: idSchema.optional() })
  .refine((q) => q.itemId || q.inspectionId, 'Zadejte artikl nebo kontrolu');

/** Office closes the inspection: results become read-only, items get their next date. */
export const closeInspectionSchema = z.object({
  /** For all checked items; empty = inspection date + the equipment type's interval. */
  nextInspectionDate: isoDate.nullable().default(null),
  note: z.string().trim().max(2000).optional(),
});

export const reopenInspectionSchema = z.object({
  reason: z.string().trim().min(3, 'Uveďte důvod znovuotevření').max(500),
});

/** `GET /server-status` (settings.manage): build time of the API and the state of the photo files. */
export const serverStatusSchema = z.object({
  /** When the running API was built (ISO), null when unknown (dev, demo). */
  apiBuiltAt: z.string().nullable(),
  photos: z.number().int(),
  /** Photos known to the database whose file is not in the storage. */
  missingFiles: z.number().int(),
  /** Photos stored with the item (nameplate) / with a defect / with the inspection. */
  byOwner: z.object({
    item: z.number().int(),
    result: z.number().int(),
    inspection: z.number().int(),
  }),
});
export type ServerStatus = z.infer<typeof serverStatusSchema>;

/** `GET /inspections/:id/close-preview`: what closing will do besides the next dates. */
export const closePreviewSchema = z.object({
  /** Defect photos of earlier closed inspections of the items checked here. */
  previousDefectPhotos: z.number().int(),
  /** They are deleted on closing (Nastavení → delete previous defect photos). */
  deletesPreviousDefectPhotos: z.boolean(),
});
export type ClosePreview = z.infer<typeof closePreviewSchema>;
