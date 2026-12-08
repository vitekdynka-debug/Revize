import {
  ALL_TYPES_INTRO_KEY,
  instructionsKey,
  LABEL_PHOTO_HEIGHT,
  LABEL_PHOTO_PLACEHOLDER,
  OTHER_EQUIPMENT_CATEGORY,
  countPlaceholder,
  protocolCategories,
  LOCATION_SEPARATOR,
  appendixColumns,
  checkDays,
  inspectionDaysText,
  projectedNextInspection,
  checkDayOf,
  appendixRow,
  DEFAULT_APPENDIX_COLUMNS,
  photoBox,
  protocolDefectGroups,
  protocolLayout,
  displayFields,
  fileNamePart,
  fillProtocolTemplate,
  formatDate,
  certificationLines,
  nextInspectionDateOf,
  PROTOCOL_PDF_MARGINS,
  protocolPageFooter,
  protocolPageHeader,
  renderProtocolHtml,
  severityOf,
  type AppendixColumn,
  type ExportType,
  type InspectionItem,
  type ProtocolData,
  type ProtocolIntroEntry,
  type ProtocolItem,
  itemTypeLabel,
  withCheckedAtColumn,
} from '@revize/shared';
import { eq, inArray } from 'drizzle-orm';
import type { AuthContext } from '../../auth/context.js';
import type { Db } from '../../db/client.js';
import {
  appUser,
  customer,
  equipmentType,
  inspection as inspectionTable,
  inspectionFinding,
  inspectionResult,
  photo,
  site,
} from '../../db/schema.js';
import { AppError } from '../../errors.js';
import type { FileStorage } from '../../infra/file-storage.js';
import type { ImageProcessor } from '../../infra/image-processor.js';
import type { PdfRenderer } from '../../infra/pdf-renderer.js';
import type { InspectionsService } from '../inspections/service.js';
import { organizationOf, settingsOf } from '../organization/service.js';
import { zipSync } from 'fflate';
import { renderProtocolDocx } from './docx.js';
import { twoPagesPerSheet } from './two-up.js';

/** Item details shown in the protocol table: the first few filled-in fields of the type. */
const DETAIL_FIELDS = 3;

/**
 * How a result appears in the protocol: the traffic light of a defect, or – for a minor defect
 * the technician did not include – just "complies" without the note.
 */
function printedResult(
  result: InspectionItem['result'],
  riskLevels: boolean,
): Pick<ProtocolItem, 'outcome' | 'defectDescription' | 'defectParts'> {
  if (!result) return { outcome: 'unchecked', defectDescription: null };
  const severity = severityOf(result);
  if (!severity) return { outcome: 'ok', defectDescription: null };
  // Types without risk levels: a defect preventing safe operation ("unfit") or not ("minor",
  // stored as green); both always printed, with their photos.
  if (!riskLevels) {
    return {
      outcome: severity === 'green' ? 'minor' : 'unfit',
      defectDescription: result.defectDescription,
      defectParts: result.defectParts,
    };
  }
  if (!result.includeInProtocol) return { outcome: 'ok', defectDescription: null };
  return {
    outcome: severity,
    defectDescription: result.defectDescription,
    defectParts: result.defectParts,
  };
}

const czechDate = (iso: string | null) => formatDate(iso);

/** The equipment list with the chosen columns (unknown keys are ignored). */
function appendixOf(
  types: ExportType[],
  items: InspectionItem[],
  keys: readonly string[],
): ProtocolData['appendix'] {
  const available = appendixColumns(types);
  // "Datum kontroly" is always in the appendix (next to the location), chosen or not.
  const withDate = withCheckedAtColumn(keys);
  const chosen = withDate
    .map((key) => available.find((c) => c.key === key))
    .filter((c): c is NonNullable<typeof c> => c !== undefined);
  if (!chosen.length) return null;
  // A minor defect left out of the protocol is printed as fit, without its note (as in the
  // protocol table).
  const riskLevelsOf = (i: InspectionItem) =>
    types.find((t) => t.id === i.equipmentTypeId)?.riskLevels ?? true;
  const printed = items.map((i) =>
    i.result && i.result.outcome === 'defect' && !i.result.includeInProtocol && riskLevelsOf(i)
      ? {
          ...i,
          result: { ...i.result, outcome: 'ok' as const, severity: null, defectDescription: null },
        }
      : i,
  );
  return {
    columns: chosen.map((c) => c.label),
    rows: printed.map((i) => ({
      cells: appendixRow(
        chosen.map((c) => c.key),
        types,
        i,
      ),
      // ANO/NE as in the protocol table: yellow and red are not fit for safe operation.
      unsafe:
        i.result !== null &&
        (riskLevelsOf(i)
          ? ['amber', 'red'].includes(severityOf(i.result) ?? '')
          : i.result.outcome === 'defect' && severityOf(i.result) !== 'green'),
    })),
  };
}

interface PhotoRef {
  storageKey: string;
  thumbnailKey: string | null;
}

export function createProtocolsService(
  db: Db,
  files: FileStorage,
  inspections: InspectionsService,
  pdf: PdfRenderer | null,
  images: ImageProcessor,
) {
  async function dataUrl(key: string | null, mimeType: string): Promise<string | null> {
    if (!key || !(await files.exists(key))) return null;
    const bytes = await files.read(key);
    return `data:${mimeType};base64,${Buffer.from(bytes).toString('base64')}`;
  }

  async function build(
    auth: AuthContext,
    inspectionId: string,
    /** Equipment types in the protocol (empty = all of the inspection). */
    equipmentTypeIds: readonly string[] = [],
    /** Columns of Příloha 1 (none = the preset columns). */
    columns: readonly string[] = [],
    forceAppendix = false,
    defectSeverities?: ProtocolData['defectSeverities'],
    shortest = false,
    /** Leave out the inspection's own photos (Fotodokumentace), e.g. photos only for the office. */
    hideOverview = false,
    /** Leave items without a result out of the tables (protocol table and Příloha 1). */
    hideUnchecked = false,
    /** Only defective equipment in the tables (companies that record only that). */
    defectsOnly = false,
    /** False: photos stay references (only the texts are wanted, e.g. the intro editor). */
    withPhotos = true,
    /** Without the introduction ("Kontrola pracovišť" switched off for this protocol). */
    hideIntro = false,
  ): Promise<ProtocolData> {
    const inspection = await inspections.get(auth, inspectionId);
    // A protocol of some equipment types contains only their items and their protocol texts.
    // Before closing, the next date of a checked item is the one closing would write.
    const items = (await inspections.items(auth, inspectionId))
      .filter((i) => !equipmentTypeIds.length || equipmentTypeIds.includes(i.equipmentTypeId))
      .map((i) => ({ ...i, nextInspectionDate: projectedNextInspection(i, inspection) }));
    // Every day an item was checked on (an inspection may take two visits).
    const inspectionDays = checkDays(items, inspection.inspectionDate);
    const daysText = inspectionDaysText({
      inspectionDate: inspection.inspectionDate,
      inspectionDays,
    });
    const org = await organizationOf(db, auth);
    const settings = settingsOf(org);
    const [[customerRow], [siteRow]] = await Promise.all([
      db.select().from(customer).where(eq(customer.id, inspection.customerId)),
      db.select().from(site).where(eq(site.id, inspection.siteId)),
    ]);
    const typeIds = [...new Set(items.map((i) => i.equipmentTypeId))];
    const types = typeIds.length
      ? await db.select().from(equipmentType).where(inArray(equipmentType.id, typeIds))
      : [];

    // Photos are references ("ref:<n>") until the layout knows their printed size; then each
    // is made from the original at 300 dpi of that size (`resolvePhotos`).
    const refs: PhotoRef[] = [];
    const refOf = (p: PhotoRef) => `ref:${refs.push(p) - 1}`;
    const resultPhotos = await db
      .select({
        itemId: inspectionResult.itemId,
        storageKey: photo.storageKey,
        thumbnailKey: photo.thumbnailKey,
      })
      .from(photo)
      .innerJoin(inspectionResult, eq(inspectionResult.id, photo.inspectionResultId))
      .where(eq(inspectionResult.inspectionId, inspectionId))
      .orderBy(photo.createdAt);
    const photosByItem = new Map<string, string[]>();
    for (const p of resultPhotos) {
      photosByItem.set(p.itemId, [...(photosByItem.get(p.itemId) ?? []), refOf(p)]);
    }
    const inspectionPhotos = await db
      .select({
        storageKey: photo.storageKey,
        thumbnailKey: photo.thumbnailKey,
        purpose: photo.purpose,
        findingId: photo.findingId,
      })
      .from(photo)
      .where(eq(photo.inspectionId, inspectionId))
      .orderBy(photo.createdAt);
    // The label photo goes into the texts (`{{foto_nalepky}}`), the photos of added findings to
    // them; neither to Fotodokumentace.
    const overviewPhotos = hideOverview
      ? []
      : inspectionPhotos.filter((p) => !p.purpose).map(refOf);
    // Findings added at the end of the defects ("Další zjištění"), with their photos.
    const findingRows = await db
      .select()
      .from(inspectionFinding)
      .where(eq(inspectionFinding.inspectionId, inspectionId))
      .orderBy(inspectionFinding.sortOrder, inspectionFinding.createdAt);
    const findings = findingRows.map((f) => ({
      text: f.text,
      photos: inspectionPhotos.filter((p) => p.findingId === f.id).map(refOf),
    }));
    const labelPhotos = inspectionPhotos.filter((p) => p.purpose === 'label').map(refOf);

    // The tables list every item of the inspection, only the checked ones, or only the defective
    // ones (as printed: a minor rack defect left out of the protocol is not one).
    const riskLevelsOf = (typeId: string) => types.find((t) => t.id === typeId)?.riskLevels ?? true;
    const listed = items.filter((i) => {
      if (hideUnchecked && !i.result) return false;
      if (!defectsOnly) return true;
      const { outcome } = printedResult(i.result, riskLevelsOf(i.equipmentTypeId));
      return outcome !== 'ok' && outcome !== 'unchecked';
    });

    const [{ protocolIntros: introOverrides } = { protocolIntros: {} }] = await db
      .select({ protocolIntros: inspectionTable.protocolIntros })
      .from(inspectionTable)
      .where(eq(inspectionTable.id, inspectionId));
    const inspectors = inspection.inspectors.map((i) => i.displayName);
    const nextDates: string[] = [];
    const valuesOf = (next: string | null, count: number, places: string[]) => ({
      pocet_zkontrolovanych: String(count),
      pracoviste: places.map((place) => `• ${place}`).join('\n'),
      firma: org.name,
      zakaznik: inspection.customerName,
      provozovna: inspection.siteName,
      datum_kontroly: daysText,
      technik: inspectors.join(', '),
      datum_pristi_kontroly: czechDate(next),
    });
    // Types of one protocol category ("Technické vybavení – ostatní" for carts, ADR-0025) are
    // printed as one section: one table, one introduction, one count.
    const categories = protocolCategories(types);
    /**
     * Pieces of a category: the count entered for the category (its lead type), else per type
     * the entered count or the items with a result, added up.
     */
    const countOf = (group: (typeof categories)[number]) =>
      inspection.checkedCounts[group.lead.id] ??
      group.types.reduce(
        (sum, t) =>
          sum +
          (inspection.checkedCounts[t.id] ??
            items.filter((i) => i.equipmentTypeId === t.id && i.result).length),
        0,
      );
    // `{{pocet Žebřík}}`: the count of any category of the protocol, in any text.
    const counts = Object.fromEntries(
      categories.map((g) => [countPlaceholder(g.category), String(countOf(g))]),
    );
    /**
     * "Popis" of an item: under a category the item's own type comes first ("Ruční vozík
     * s opěrnými tyčemi · 500 kg"), values already in it are not repeated; under its own type
     * name the first filled-in fields.
     */
    const detailsOf = (
      type: (typeof types)[number],
      values: Record<string, unknown>,
      category: string,
    ) => {
      const fields = displayFields(type.fieldDefinitions, values).map((f) => String(f.value));
      if (category === type.name) return fields.slice(0, DETAIL_FIELDS).join(' · ');
      const label = itemTypeLabel(type, values);
      const lower = label.toLocaleLowerCase('cs');
      return [
        label,
        ...fields.filter((v) => !lower.includes(v.toLocaleLowerCase('cs'))).slice(0, DETAIL_FIELDS),
      ].join(' · ');
    };
    const sections = categories.map((group) => {
      const { category, types: groupTypes } = group;
      const ids = new Set(groupTypes.map((t) => t.id));
      const typeOf = (id: string) => groupTypes.find((t) => t.id === id)!;
      // Before closing: the earliest next date of the checked items, each counted from the day
      // it was checked by its interval (item → location → site → type).
      const groupItems = items.filter((i) => ids.has(i.equipmentTypeId));
      const checkedNext = groupItems
        .filter((i) => i.result)
        .map((i) =>
          nextInspectionDateOf(
            checkDayOf(inspection.inspectionDate, i.result!.checkedAt),
            i.intervalMonths,
            null,
          ),
        )
        .sort();
      const next =
        inspection.nextInspectionDate ??
        checkedNext[0] ??
        nextInspectionDateOf(
          inspection.inspectionDate,
          groupItems.length
            ? Math.min(...groupItems.map((i) => i.intervalMonths))
            : Math.min(...groupTypes.map((t) => t.defaultIntervalMonths)),
          null,
        );
      nextDates.push(next);
      const checked = items.filter((i) => ids.has(i.equipmentTypeId) && i.result);
      const checkedCount = countOf(group);
      // The halls (first level of the location) where the types were checked, as list items.
      const places = [
        ...new Set(checked.map((i) => i.locationPath[0]).filter((p): p is string => Boolean(p))),
      ];
      const values = { ...valuesOf(next, checkedCount, places), ...counts };
      // "Pokyny k provádění kontrol": the types' texts, or the text edited for this protocol
      // (`instructions:<lead type>`), kept with placeholders for editing.
      const textTemplate =
        introOverrides[instructionsKey(group.lead.id)] ??
        [...new Set(groupTypes.map((t) => t.protocolTemplate.trim()))].filter(Boolean).join('\n\n');
      const text = fillProtocolTemplate(textTemplate, values).trim();
      // The introduction only for a workplace check ("Kontrola pracovišť"; ladders, racks: none):
      // of the type named like the category, else of the first one with an introduction; edited
      // for this protocol under the category's lead type (ADR-0024). Kept with its placeholders
      // (`introTemplate`, for editing) and filled in (`intro`).
      const workplace = groupTypes.filter((t) => t.workplaceCheck);
      const source =
        workplace.find((t) => t.name === category && t.protocolIntro.trim()) ??
        workplace.find((t) => t.protocolIntro.trim()) ??
        workplace[0];
      const introTemplate = introOverrides[group.lead.id] ?? (source ? source.protocolIntro : '');
      // The type's own sentence about what was checked ("přenosných žebříků dle ČSN EN 131"),
      // for adding the category to the introduction of a workplace check.
      const introSource = groupTypes.find((t) => t.protocolIntro.trim());
      const what = introSource
        ? /byla provedena kontrola ([^.:\n]+)/.exec(introSource.protocolIntro)?.[1]?.trim()
        : undefined;
      const addition = [
        `Na pracovištích dále byla provedena kontrola {{${countPlaceholder(category)}}} ks ${
          what ?? `– ${category}`
        }.`,
        ...(introSource?.protocolIntro.includes(LABEL_PHOTO_PLACEHOLDER)
          ? [
              'Zkontrolované kusy byly označeny nálepkou s vyznačením data příští kontroly a nosnosti.',
            ]
          : []),
      ].join('\n');
      const rows: ProtocolItem[] = listed
        .filter((i) => ids.has(i.equipmentTypeId))
        .map((i) => ({
          id: i.id,
          itemNumber: i.itemNumber,
          designation: i.designation,
          typeLabel: itemTypeLabel(typeOf(i.equipmentTypeId), i.fieldValues),
          location: i.locationPath.join(LOCATION_SEPARATOR),
          details: detailsOf(typeOf(i.equipmentTypeId), i.fieldValues, category),
          ...printedResult(i.result, typeOf(i.equipmentTypeId).riskLevels),
          photos:
            (typeOf(i.equipmentTypeId).riskLevels && i.result?.includeInProtocol === false) ||
            i.result?.photosInProtocol === false
              ? []
              : (photosByItem.get(i.id) ?? []),
        }));
      return {
        typeId: group.lead.id,
        typeName: category,
        text,
        introTemplate,
        intro: fillProtocolTemplate(introTemplate, values),
        textTemplate,
        addition,
        what,
        values,
        items: rows,
        checkedCount,
      };
    });
    // One introduction: the section's, or for several sections the workplace check's with the
    // other categories added at its end ("Na pracovištích dále byla provedena kontrola 2 ks
    // přenosných žebříků…"); none without a workplace check. Edited under `all` (ADR-0024).
    const checkedPlaces = [
      ...new Set(
        items
          .filter((i) => i.result)
          .map((i) => i.locationPath[0])
          .filter((p): p is string => Boolean(p)),
      ),
    ];
    const combinedValues = {
      ...valuesOf(
        [...nextDates].sort()[0] ?? null,
        sections.reduce((sum, s) => sum + s.checkedCount, 0),
        checkedPlaces,
      ),
      ...counts,
    };
    const main =
      sections.find((s) => s.typeName === OTHER_EQUIPMENT_CATEGORY && s.introTemplate.trim()) ??
      sections.find((s) => s.introTemplate.trim());
    const mentions = (text: string, s: (typeof sections)[number]) => {
      const lower = text.toLocaleLowerCase('cs');
      return (
        lower.includes(`{{${countPlaceholder(s.typeName)}}}`.toLocaleLowerCase('cs')) ||
        Boolean(s.what && lower.includes(s.what.toLocaleLowerCase('cs')))
      );
    };
    const combinedTemplate =
      introOverrides[ALL_TYPES_INTRO_KEY] ??
      (main
        ? [
            main.introTemplate.trim(),
            // Not when the text already speaks about the category (written by hand before).
            ...sections
              .filter((s) => s !== main && !mentions(main.introTemplate, s))
              .flatMap((s) => ['', s.addition]),
          ].join('\n')
        : '');
    const introTemplate =
      sections.length <= 1 ? (sections[0]?.introTemplate ?? '') : combinedTemplate;
    const intro =
      sections.length <= 1
        ? (sections[0]?.intro ?? '')
        : fillProtocolTemplate(combinedTemplate, {
            ...combinedValues,
            // "Celkem bylo zkontrolováno …" of the workplace text: its own count.
            ...(main ? { pocet_zkontrolovanych: String(main.checkedCount) } : {}),
          });

    // Version of this protocol (page header) unless fixed in Nastavení: 1 + reopenings; the lead
    // technician's own authorization.
    const [issued] = await db
      .select({
        reopenedCount: inspectionTable.reopenedCount,
        certification: appUser.certification,
        certifications: appUser.certifications,
      })
      .from(inspectionTable)
      .innerJoin(appUser, eq(appUser.id, inspectionTable.leadInspectorId))
      .where(eq(inspectionTable.id, inspection.id));
    // "Datum vydání formuláře": when the text of the type's protocol form was approved internally
    // (Typy vybavení); with several types the newest of their forms; otherwise Nastavení, else
    // empty (not a date of the inspection).
    const formDates = types
      .filter((t) => !equipmentTypeIds.length || equipmentTypeIds.includes(t.id))
      .flatMap((t) => (t.formIssueDate ? [t.formIssueDate] : []))
      .sort();
    const issueDate = formDates.length
      ? czechDate(formDates.at(-1)!)
      : settings.protocolIssueDate || '';
    const version = settings.protocolVersion || String((issued?.reopenedCount ?? 0) + 1);

    const data: ProtocolData = {
      number: `${inspection.inspectionDate}/${inspection.id.slice(-8)}`,
      final: inspection.status === 'closed',
      company: {
        name: org.name,
        companyId: settings.companyId,
        address: settings.address,
        phone: settings.phone,
        email: settings.email,
        web: settings.web,
        logo: await dataUrl(org.logoKey, org.logoMimeType ?? 'image/png'),
        footer: settings.protocolFooter,
        // The lead technician's authorization for the types of this protocol.
        certification: certificationLines(
          issued?.certification ?? '',
          issued?.certifications ?? {},
          types.map((t) => ({ id: t.id, name: t.name })),
        ).join('\n'),
        issueDate,
        version,
        pageFooter: settings.pageFooter,
      },
      customer: {
        name: inspection.customerName,
        companyId: customerRow?.companyId ?? null,
        address: customerRow?.address ?? null,
      },
      site: { name: inspection.siteName, address: siteRow?.address ?? null },
      inspectionDate: inspection.inspectionDate,
      inspectionDays,
      // Before closing: the date closing would set (the earliest of the types' intervals).
      nextInspectionDate: inspection.nextInspectionDate ?? nextDates.sort()[0] ?? null,
      inspectors,
      leadInspector: inspection.leadInspectorName,
      note: inspection.note,
      sections,
      intro: hideIntro ? '' : intro,
      introTemplate,
      overviewPhotos,
      findings,
      labelPhotos,
      defectsOnly,
      appendix: appendixOf(types, listed, columns.length ? columns : DEFAULT_APPENDIX_COLUMNS),
      forceAppendix,
      defectSeverities,
      shortest,
      generatedAt: new Date().toISOString(),
    };
    return withPhotos ? resolvePhotos(data, refs) : data;
  }

  /**
   * Photos at 300 dpi of the size the layout prints them (JPEG, cropped to 4:3). Photos of
   * defects without a card (other severities) are left out. Falls back to the thumbnail.
   */
  async function resolvePhotos(data: ProtocolData, refs: PhotoRef[]): Promise<ProtocolData> {
    const layout = protocolLayout(data);
    const dpmm = 300 / 25.4;
    const height = Math.round(layout.photoHeight * dpmm);
    // Width as printed: depends on the column and how many photos share a row of the card.
    const widthFor = (columns: 1 | 2 | 3, count: number) =>
      Math.round(photoBox(columns, layout.photoHeight, count).width * dpmm);
    const shown = new Set(
      protocolDefectGroups(data).flatMap((g) =>
        g.places.flatMap((p) => p.defects.map((d) => d.id ?? d.itemNumber)),
      ),
    );
    const resolve = async (ref: string, width: number): Promise<string | null> => {
      const p = refs[Number(ref.slice(4))];
      if (!p) return null;
      if (await files.exists(p.storageKey)) {
        const fitted = await images.fit(await files.read(p.storageKey), width, height);
        if (fitted) return `data:image/jpeg;base64,${Buffer.from(fitted).toString('base64')}`;
      } else {
        // The database knows the photo but the file storage does not have it (lost volume?).
        console.warn(`protocol: photo file missing in storage: ${p.storageKey}`);
      }
      return dataUrl(p.thumbnailKey, 'image/jpeg');
    };
    const all = async (list: string[], columns: 1 | 2 | 3) => {
      const width = widthFor(columns, list.length);
      return (await Promise.all(list.map((ref) => resolve(ref, width)))).filter(
        (u): u is string => u !== null,
      );
    };
    const sections = [];
    for (const section of data.sections) {
      const items = [];
      for (const item of section.items) {
        items.push({
          ...item,
          photos: shown.has(item.id ?? item.itemNumber)
            ? await all(item.photos, layout.defectColumns)
            : [],
        });
      }
      sections.push({ ...section, items });
    }
    // Label photos: as printed in the texts (fixed height, 4:3 at most).
    const labelHeight = Math.round(LABEL_PHOTO_HEIGHT * dpmm);
    const labelPhotos = (
      await Promise.all(
        (data.labelPhotos ?? []).map(async (ref) => {
          const p = refs[Number(ref.slice(4))];
          if (!p) return null;
          if (await files.exists(p.storageKey)) {
            // As the user cut it: only scaled to the printed height, never cropped.
            const fitted = await images.fit(
              await files.read(p.storageKey),
              labelHeight,
              labelHeight,
              true,
            );
            if (fitted) return `data:image/jpeg;base64,${Buffer.from(fitted).toString('base64')}`;
          }
          return dataUrl(p.thumbnailKey, 'image/jpeg');
        }),
      )
    ).filter((u): u is string => u !== null);
    return {
      ...data,
      sections,
      overviewPhotos: await all(data.overviewPhotos, 1),
      // Like the defect cards (the layout's columns and photo size).
      findings: await Promise.all(
        (data.findings ?? []).map(async (f) => ({
          ...f,
          photos: await all(f.photos, layout.defectColumns),
        })),
      ),
      labelPhotos,
    };
  }

  /** `protokol-Provozovna-Brno-2026-11-03` (+ `-Zebrik` for a protocol of one type). */
  const baseName = (data: ProtocolData, options: ProtocolOptions) =>
    [
      options.part === 'appendix' ? 'priloha-1' : 'protokol',
      fileNamePart(data.site.name),
      data.inspectionDate,
      ...(options.equipmentTypeIds?.length && data.sections.length === 1
        ? [fileNamePart(data.sections[0]!.typeName)]
        : []),
    ].join('-');

  return {
    async html(auth: AuthContext, inspectionId: string, options: ProtocolOptions = {}) {
      return renderProtocolHtml(
        await build(
          auth,
          inspectionId,
          options.equipmentTypeIds,
          options.columns,
          options.forceAppendix,
          options.severities,
          options.shortest,
          options.hideOverview,
          options.hideUnchecked,
          options.defectsOnly,
          true,
          options.hideIntro,
        ),
        { part: options.part },
      );
    },

    /** `twoUp`: two A4 pages side by side on each landscape A4 sheet. */
    async pdf(
      auth: AuthContext,
      inspectionId: string,
      options: ProtocolOptions & { twoUp?: boolean } = {},
    ): Promise<{ data: Uint8Array; fileName: string }> {
      if (!pdf) {
        throw new AppError(501, 'pdf_unavailable', 'PDF se zde nevytváří, použijte tisk náhledu.');
      }
      const data = await build(
        auth,
        inspectionId,
        options.equipmentTypeIds,
        options.columns,
        options.forceAppendix,
        options.severities,
        options.shortest,
        options.hideOverview,
        options.hideUnchecked,
        options.defectsOnly,
        true,
        options.hideIntro,
      );
      const bytes = await pdf.render(
        renderProtocolHtml(data, { pageFrame: false, part: options.part }),
        {
          header: protocolPageHeader(data),
          footer: protocolPageFooter(data),
          margin: PROTOCOL_PDF_MARGINS,
        },
      );
      return {
        data: options.twoUp ? await twoPagesPerSheet(bytes) : bytes,
        fileName: `${baseName(data, options)}${options.twoUp ? '-2-na-list' : ''}.pdf`,
      };
    },

    /** The protocol as an editable Word document (works in the browser demo too). */
    async docx(
      auth: AuthContext,
      inspectionId: string,
      options: ProtocolOptions = {},
    ): Promise<{ data: Uint8Array; fileName: string }> {
      const data = await build(
        auth,
        inspectionId,
        options.equipmentTypeIds,
        options.columns,
        options.forceAppendix,
        options.severities,
        options.shortest,
        options.hideOverview,
        options.hideUnchecked,
        options.defectsOnly,
        true,
        options.hideIntro,
      );
      return {
        data: await renderProtocolDocx(data, options.part),
        fileName: `${baseName(data, options)}.docx`,
      };
    },

    /** One PDF protocol per equipment type of the inspection (or of the chosen ones), as ZIP. */
    async pdfPerType(
      auth: AuthContext,
      inspectionId: string,
      options: ProtocolOptions & { twoUp?: boolean } = {},
    ): Promise<{ data: Uint8Array; fileName: string }> {
      const items = await inspections.items(auth, inspectionId);
      const typeIds = [...new Set(items.map((i) => i.equipmentTypeId))].filter(
        (id) => !options.equipmentTypeIds?.length || options.equipmentTypeIds.includes(id),
      );
      // One protocol per protocol category: carts go with "Technické vybavení – ostatní".
      const rows = typeIds.length
        ? await db
            .select({
              id: equipmentType.id,
              name: equipmentType.name,
              category: equipmentType.protocolCategory,
            })
            .from(equipmentType)
            .where(inArray(equipmentType.id, typeIds))
        : [];
      const byCategory = new Map<string, string[]>();
      for (const row of rows) {
        const key = row.category?.trim() || row.name;
        byCategory.set(key, [...(byCategory.get(key) ?? []), row.id]);
      }
      const files: Record<string, Uint8Array> = {};
      let base = 'protokoly';
      for (const ids of byCategory.values()) {
        // One after another: Chromium renders one PDF at a time.
        const file = await this.pdf(auth, inspectionId, { ...options, equipmentTypeIds: ids });
        files[file.fileName] = file.data;
        base = file.fileName.replace(/^protokol-/, 'protokoly-').replace(/-[^-]+\.pdf$/, '');
      }
      return { data: zipSync(files, { level: 0 }), fileName: `${base}.zip` };
    },

    /** Columns that can be chosen for the appendix (fixed ones and the types' fields). */
    /**
     * The introductions as this protocol prints them, for editing them for this inspection: the
     * edited text (raw, placeholders kept) or the type's text with the values filled in.
     */
    async intros(
      auth: AuthContext,
      inspectionId: string,
      equipmentTypeIds: readonly string[] = [],
    ): Promise<ProtocolIntroEntry[]> {
      const [row] = await db
        .select({ protocolIntros: inspectionTable.protocolIntros })
        .from(inspectionTable)
        .where(eq(inspectionTable.id, inspectionId));
      const overrides = row?.protocolIntros ?? {};
      const data = await build(
        auth,
        inspectionId,
        equipmentTypeIds,
        [],
        false,
        undefined,
        false,
        true,
        false,
        false,
        false,
      );
      // The introduction only where there is one (a workplace check, or one edited before).
      const withText = (entries: ProtocolIntroEntry[]) =>
        entries.filter((e) => e.text.trim() || e.custom);
      const intros: ProtocolIntroEntry[] =
        data.sections.length > 1
          ? withText([
              {
                kind: 'intro',
                key: ALL_TYPES_INTRO_KEY,
                typeName: 'všechny typy',
                text: overrides[ALL_TYPES_INTRO_KEY] ?? data.introTemplate ?? '',
                custom: overrides[ALL_TYPES_INTRO_KEY] !== undefined,
              },
            ])
          : withText(
              data.sections.map((s) => ({
                kind: 'intro' as const,
                key: s.typeId!,
                typeName: s.typeName,
                text: overrides[s.typeId!] ?? s.introTemplate ?? '',
                custom: overrides[s.typeId!] !== undefined,
              })),
            );
      // "Pokyny k provádění kontrol" of every category of the protocol, also when empty (to
      // write some for this protocol).
      const instructions: ProtocolIntroEntry[] = data.sections.map((s) => {
        const key = instructionsKey(s.typeId!);
        return {
          kind: 'instructions',
          key,
          typeName: s.typeName,
          text: overrides[key] ?? s.textTemplate ?? '',
          custom: overrides[key] !== undefined,
        };
      });
      return [...intros, ...instructions];
    },

    async columns(
      auth: AuthContext,
      inspectionId: string,
      /** The types of the protocol: only their fields can fill a column (empty = all). */
      equipmentTypeIds: readonly string[] = [],
    ): Promise<AppendixColumn[]> {
      const items = await inspections.items(auth, inspectionId);
      const typeIds = [...new Set(items.map((i) => i.equipmentTypeId))].filter(
        (id) => !equipmentTypeIds.length || equipmentTypeIds.includes(id),
      );
      const types = typeIds.length
        ? await db.select().from(equipmentType).where(inArray(equipmentType.id, typeIds))
        : [];
      return appendixColumns(types.sort((a, b) => a.name.localeCompare(b.name, 'cs')));
    },
  };
}

/** Options of a protocol: one equipment type only, Příloha 1 columns and use, one part only. */
export interface ProtocolOptions {
  /** Equipment types in the protocol (empty = all of the inspection). */
  equipmentTypeIds?: string[];
  columns?: string[];
  /** Příloha 1 even when the table fits on the first page. */
  forceAppendix?: boolean;
  /** `appendix`: only Příloha 1. */
  part?: 'all' | 'appendix';
  /** Risk levels whose defects get cards with photos (default all). */
  severities?: ('red' | 'amber' | 'green')[];
  /** The fewest pages (minimal photos, more columns) even within 8 pages. */
  shortest?: boolean;
  /** Without the inspection's own photos (Fotodokumentace). */
  hideOverview?: boolean;
  /** Without the items that were not checked in the tables. */
  hideUnchecked?: boolean;
  /** Only defective equipment in the tables, with the count of checked pieces. */
  defectsOnly?: boolean;
  /** Without the introduction of the workplace check. */
  hideIntro?: boolean;
}

export type ProtocolsService = ReturnType<typeof createProtocolsService>;
