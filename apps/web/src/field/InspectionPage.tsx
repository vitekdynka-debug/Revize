import {
  Alert,
  Badge,
  Box,
  Button,
  Drawer,
  Group,
  Loader,
  Modal,
  Paper,
  Progress,
  SegmentedControl,
  Select,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
  Title,
  UnstyledButton,
} from '@mantine/core';
import {
  LOCATION_SEPARATOR,
  canonicalItemNumber,
  designationTokens,
  itemLabel,
  itemTypeLabel,
  normalizeDesignation,
  findScannedItem,
  newId,
  outcomeLabel,
  parseScanPayload,
  progressOf,
  protocolCategories,
  severityOf,
  type EquipmentType,
  type Inspection,
  type InspectionItem,
  type InspectionResult,
  type Photo,
} from '@revize/shared';
import {
  IconArrowLeft,
  IconCamera,
  IconCloudUpload,
  IconDialpad,
  IconFlag,
  IconPlus,
  IconQrcode,
  IconSearch,
} from '@tabler/icons-react';
import { useMediaQuery } from '@mantine/hooks';
import { useNavigate, useParams } from '@tanstack/react-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  useDeletePhoto,
  useEquipmentTypes,
  useInspection,
  useCreateFieldItem,
  useUpdateFieldItem,
  useCreateFieldLocation,
  useInspectionItems,
  useCheckedCounts,
  useOutbox,
  usePendingPhotos,
  usePhotos,
  useSetCheckedCount,
  useUploadPhoto,
} from '../api/hooks.js';
import { CheckedCounts } from '../components/CheckedCounts.js';
import { ItemForm } from '../components/ItemForm.js';
import { ButtonLink } from '../components/links.js';
import { notifyError, notifySaved } from '../lib/notify.js';
import { cancelPhoto } from '../offline/outbox.js';
import { pickPhoto, preparePhoto } from '../platform/photos.js';
import { listenForHardwareScanner, scanFeedback } from '../platform/scanner.js';
import { ItemSheet } from './ItemSheet.js';
import { NumberPad } from './NumberPad.js';
import { usePhotoEditor } from './PhotoEditor.js';
import { PhotoStrip, useLocalPhotos } from './PhotoStrip.js';
import { ScannerOverlay } from './ScannerOverlay.js';

type Filter = 'unchecked' | 'defects' | 'all';
type Source = 'list' | 'scan';

const SEVERITY_COLORS = { green: 'teal', amber: 'yellow', red: 'red' } as const;

function resultColor(result: InspectionResult, riskLevels = true) {
  const severity = severityOf(result);
  if (!riskLevels) return severity === 'green' ? 'yellow' : severity ? 'red' : 'green';
  return severity ? SEVERITY_COLORS[severity] : 'green';
}

function matches(item: InspectionItem, text: string) {
  const q = text.trim().toLowerCase();
  if (!q) return true;
  const digits = q.replace(/^0+/, '');
  const designation = normalizeDesignation(q);
  return (
    (digits !== '' && (item.itemNumber?.startsWith(digits) ?? false)) ||
    (designation !== '' &&
      item.designation !== null &&
      normalizeDesignation(item.designation).includes(designation)) ||
    (item.qrCode?.toLowerCase().includes(q) ?? false) ||
    JSON.stringify(item.fieldValues).toLowerCase().includes(q)
  );
}

/** Group label of a row: the location without its last level (e.g. "Hala A › Řada 1"). */
function groupOf(item: InspectionItem) {
  return item.locationPath.length > 1
    ? item.locationPath.slice(0, -1).join(LOCATION_SEPARATOR)
    : (item.locationPath[0] ?? 'Bez umístění');
}

function ItemRow({
  item,
  type,
  pending,
  onOpen,
}: {
  item: InspectionItem;
  type: EquipmentType | undefined;
  /** Changes of this item are still waiting on the device. */
  pending: boolean;
  onOpen: () => void;
}) {
  const position = item.locationPath.length > 1 ? item.locationPath.at(-1) : null;
  const manufacturer = item.fieldValues.manufacturer;
  return (
    <UnstyledButton
      onClick={onOpen}
      w="100%"
      data-testid={`item-${item.itemNumber ?? item.designation ?? item.id}`}
    >
      <Paper withBorder p="sm" radius="md">
        <Group justify="space-between" wrap="nowrap">
          <Group gap="md" wrap="nowrap">
            <Text
              ff="monospace"
              fw={700}
              fz={22}
              miw={110}
              c={item.itemNumber ? undefined : 'dimmed'}
            >
              {item.itemNumber ?? '–'}
            </Text>
            <div>
              <Text fw={500}>
                {item.designation && (
                  <Text span fw={700} mr={8}>
                    {item.designation}
                  </Text>
                )}
                {itemTypeLabel(type, item.fieldValues)}
              </Text>
              <Text size="sm" c="dimmed">
                {[position, typeof manufacturer === 'string' ? manufacturer : null]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            </div>
          </Group>
          <Group gap="xs" wrap="nowrap">
            {pending && (
              <IconCloudUpload
                size={20}
                color="var(--mantine-color-orange-6)"
                aria-label="Čeká na odeslání"
              />
            )}
            {item.needsDetails && <Badge color="grape">předběžný</Badge>}
            {item.status === 'out_of_service' && !item.result?.takenOutOfService && (
              <Badge color="gray">Mimo provoz</Badge>
            )}
            {item.result ? (
              <Badge size="lg" color={resultColor(item.result, type?.riskLevels)}>
                {outcomeLabel(item.result, type?.riskLevels)}
              </Badge>
            ) : (
              <Badge size="lg" variant="outline" color="gray">
                Nezkontrolováno
              </Badge>
            )}
          </Group>
        </Group>
      </Paper>
    </UnstyledButton>
  );
}

function InspectionPhotos({
  inspectionId,
  readOnly,
  inspection,
  items,
  types,
}: {
  inspectionId: string;
  readOnly: boolean;
  inspection: Inspection | undefined;
  items: InspectionItem[];
  types: EquipmentType[];
}) {
  const photos = usePhotos({ inspectionId });
  const pending = usePendingPhotos({ owner: 'inspection', inspectionId });
  const pendingOverview = useMemo(() => pending.filter((p) => !p.purpose), [pending]);
  const pendingLabel = useMemo(() => pending.filter((p) => p.purpose === 'label'), [pending]);
  const local = useLocalPhotos(pendingOverview);
  const localLabel = useLocalPhotos(pendingLabel);
  const upload = useUploadPhoto();
  const remove = useDeletePhoto();
  const photoEditor = usePhotoEditor();
  const counts = useCheckedCounts(inspection);
  const setCount = useSetCheckedCount(inspectionId);
  // One count per protocol category (carts with "Technické vybavení – ostatní", ADR-0025),
  // stored under the category's lead type.
  const countTypes = protocolCategories(
    types.filter((t) => items.some((i) => i.equipmentTypeId === t.id)),
  ).map((g) => ({
    id: g.lead.id,
    name: g.category,
    checked: items.filter((i) => g.types.some((t) => t.id === i.equipmentTypeId) && i.result)
      .length,
  }));
  const add = async (purpose?: 'label') => {
    const file = await pickPhoto();
    if (!file) return;
    const edit = await photoEditor.edit(file);
    if (!edit) return;
    try {
      await upload.mutateAsync({
        id: newId(),
        file: await preparePhoto(file, edit),
        owner: 'inspection',
        inspectionId,
        takenAt: new Date().toISOString(),
        ...(purpose ? { purpose } : {}),
      });
    } catch (error) {
      notifyError(error);
    }
  };
  const onDelete = (p: Photo) => {
    if (window.confirm('Smazat fotku?')) remove.mutate({ id: p.id }, { onError: notifyError });
  };
  return (
    <Stack gap="xl">
      {photoEditor.editor}
      <PhotoStrip
        title="Celkové fotky kontroly"
        description="Hala, přístup, situace – nepatří k žádnému artiklu."
        photos={(photos.data ?? []).filter((p) => !p.purpose)}
        local={local}
        busy={upload.isPending}
        disabled={readOnly}
        onAdd={() => void add()}
        onDeleteLocal={(p) => void cancelPhoto(p.id)}
        onDelete={onDelete}
      />
      <PhotoStrip
        title="Fotka nálepky"
        description="Nálepka s nosností a datem příští kontroly – do protokolu na místo {{foto_nalepky}}."
        photos={(photos.data ?? []).filter((p) => p.purpose === 'label')}
        local={localLabel}
        busy={upload.isPending}
        disabled={readOnly}
        onAdd={() => void add('label')}
        onDeleteLocal={(p) => void cancelPhoto(p.id)}
        onDelete={onDelete}
      />
      <CheckedCounts
        types={countTypes}
        counts={counts}
        disabled={readOnly}
        onSave={(equipmentTypeId, count) =>
          setCount.mutate(
            { equipmentTypeId, count },
            { onSuccess: () => notifySaved('Počet uložen'), onError: notifyError },
          )
        }
      />
    </Stack>
  );
}

/** The technician's working view of one inspection (field mode, M5). */
export function InspectionPage() {
  const { inspectionId } = useParams({ from: '/field/teren/kontrola/$inspectionId' });
  const navigate = useNavigate();
  const inspection = useInspection(inspectionId);
  const itemsQuery = useInspectionItems(inspectionId);
  const types = useEquipmentTypes(true);
  const items = useMemo(() => itemsQuery.data ?? [], [itemsQuery.data]);
  // Quick keys of the number pad: the letter parts of the designations in this inspection.
  const designationKeys = useMemo(
    () => designationTokens(items.map((i) => i.designation)),
    [items],
  );
  const typeById = useMemo(() => new Map((types.data ?? []).map((t) => [t.id, t])), [types.data]);
  // New items: the types inspected here first ("Další typy…" for the rest) and the text values
  // already used in this inspection (manufacturers, descriptions…) offered while typing.
  const inspectedTypeIds = useMemo(
    () => [...new Set(items.map((i) => i.equipmentTypeId))],
    [items],
  );
  const valueSuggestions = useMemo(() => {
    const byKey = new Map<string, Set<string>>();
    for (const item of items) {
      for (const [key, value] of Object.entries(item.fieldValues)) {
        if (typeof value !== 'string' || !value.trim()) continue;
        byKey.set(key, (byKey.get(key) ?? new Set()).add(value.trim()));
      }
    }
    return Object.fromEntries(
      [...byKey].map(([key, values]) => [
        key,
        [...values].sort((a, b) => a.localeCompare(b, 'cs')),
      ]),
    );
  }, [items]);

  const [filter, setFilter] = useState<Filter>('unchecked');
  const [typeFilter, setTypeFilter] = useState<string | null>(null);
  const [hallFilter, setHallFilter] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  // The open card survives a reload (iPadOS reloads the page after the camera now and then).
  const openKey = `revize:open:${inspectionId}`;
  const [open, setOpen] = useState<{ id: string; source: Source } | null>(() => {
    try {
      const raw = sessionStorage.getItem(openKey);
      return raw ? (JSON.parse(raw) as { id: string; source: Source }) : null;
    } catch {
      return null;
    }
  });
  useEffect(() => {
    try {
      if (open) sessionStorage.setItem(openKey, JSON.stringify(open));
      else sessionStorage.removeItem(openKey);
    } catch {
      // Not stored: the card is just not reopened after a reload.
    }
  }, [open, openKey]);
  const [scanning, setScanning] = useState(false);
  const [padOpen, setPadOpen] = useState(false);
  const [unknown, setUnknown] = useState<string | null>(null);
  const unknownTarget = unknown ? parseScanPayload(unknown) : null;
  const unknownNumber = unknownTarget?.kind === 'digits' ? unknownTarget.itemNumber : null;
  const [newItem, setNewItem] = useState<{
    qrCode?: string;
    itemNumber?: string;
    /** "Založit podobný": type, location and values of this item. */
    copyOf?: InspectionItem;
  } | null>(null);
  const [photosOpen, setPhotosOpen] = useState(false);
  const [finishing, setFinishing] = useState(false);

  const outbox = useOutbox();
  const pendingItems = useMemo(() => new Set(outbox.map((c) => c.itemId)), [outbox]);
  const createItem = useCreateFieldItem(inspectionId);
  const updateItem = useUpdateFieldItem(inspectionId);
  // The item whose details are edited (the card is closed meanwhile and reopened after).
  const [editing, setEditing] = useState<{ item: InspectionItem; source: Source } | null>(null);
  // Phones: smaller buttons so the labels fit (the layout is made for the iPad).
  const phone = useMediaQuery('(max-width: 48em)') ?? false;
  const createLocation = useCreateFieldLocation(inspection.data?.siteId ?? '', inspectionId);
  const readOnly = inspection.data?.status === 'closed';
  const progress = progressOf(items);
  const openItem = items.find((i) => i.id === open?.id) ?? null;
  // The last item whose card was open: a label scanned for it (e.g. a rack without číslo TZ)
  // is offered to that item first.
  const [lastOpenedId, setLastOpenedId] = useState<string | null>(null);
  useEffect(() => {
    if (open) setLastOpenedId(open.id);
  }, [open]);
  const withoutNumber = items.filter((i) => i.itemNumber === null);
  const [assignTo, setAssignTo] = useState<string | null>(null);
  useEffect(() => {
    if (unknown === null) return;
    const last = withoutNumber.find((i) => i.id === lastOpenedId);
    setAssignTo(last?.id ?? null);
    // Only when a new unknown code arrives.
  }, [unknown]);
  const assignNumber = async () => {
    const target = withoutNumber.find((i) => i.id === assignTo);
    if (!target || !unknownNumber) return;
    try {
      await updateItem.mutateAsync({
        id: target.id,
        label: itemLabel(target),
        changes: { itemNumber: unknownNumber },
        preview: { itemNumber: unknownNumber },
      });
      notifySaved(`${itemLabel(target)}: číslo TZ ${unknownNumber} uloženo v zařízení`);
      setUnknown(null);
      setOpen({ id: target.id, source: 'scan' });
    } catch (error) {
      notifyError(error);
    }
  };

  const halls = useMemo(
    () => [...new Set(items.map((i) => i.locationPath[0]).filter((h): h is string => !!h))],
    [items],
  );
  // Items of the chosen hall, type and search: the counts follow them ("zbývá" of racks only).
  const scoped = useMemo(
    () =>
      items.filter(
        (i) =>
          (!typeFilter || i.equipmentTypeId === typeFilter) &&
          (!hallFilter || i.locationPath[0] === hallFilter) &&
          matches(i, search),
      ),
    [items, typeFilter, hallFilter, search],
  );
  const filtered = scoped.length !== items.length;
  const scopedProgress = progressOf(scoped);
  const visible = useMemo(
    () =>
      scoped.filter(
        (i) =>
          filter === 'all' || (filter === 'unchecked' ? !i.result : i.result?.outcome === 'defect'),
      ),
    [scoped, filter],
  );
  const groups = useMemo(() => {
    const map = new Map<string, InspectionItem[]>();
    for (const item of visible) map.set(groupOf(item), [...(map.get(groupOf(item)) ?? []), item]);
    return [...map];
  }, [visible]);

  /** A code from the camera, a Bluetooth scanner or the number pad. */
  const handleCode = (text: string, source: Source = 'scan'): boolean => {
    const target = parseScanPayload(text);
    const found = target ? findScannedItem(items, target) : null;
    if (found) {
      scanFeedback.success();
      setOpen({ id: found.id, source });
      return true;
    }
    scanFeedback.failure();
    return false;
  };
  const handleRef = useRef(handleCode);
  handleRef.current = handleCode;

  useEffect(
    () =>
      listenForHardwareScanner((text) => {
        if (!handleRef.current(text)) setUnknown(text);
      }),
    [],
  );

  // After a result the list is shown again (the next item is chosen by the technician).
  const afterSave = () => setOpen(null);
  // ‹ › on the card: the items of the list as filtered. The open item may have left the list
  // (checked under "Nezkontrolované"); then the arrows go on from where it was.
  const [walk, setWalk] = useState<InspectionItem[]>([]);
  useEffect(() => {
    if (!open) return;
    if (!walk.some((i) => i.id === open.id)) setWalk(visible);
    // Taken when a card opens outside the current walk only.
  }, [open]);
  const cardIndex = open ? walk.findIndex((i) => i.id === open.id) : -1;

  if (inspection.isPending || itemsQuery.isPending) return <Loader m="xl" />;
  if (inspection.error) return <Alert color="red">{inspection.error.message}</Alert>;
  const data = inspection.data;

  return (
    <Stack maw={1100} mx="auto" gap="md">
      <Group justify="space-between" align="flex-start">
        <Group gap="sm" align="flex-start">
          <ButtonLink to="/teren" variant="subtle" px="xs" aria-label="Zpět na kontroly">
            <IconArrowLeft />
          </ButtonLink>
          <div>
            <Title order={2}>{data.siteName}</Title>
            <Text c="dimmed">
              {data.customerName} ·{' '}
              {data.equipmentTypeIds.length
                ? data.equipmentTypeIds.map((id) => typeById.get(id)?.name ?? '?').join(', ')
                : 'všechny typy'}
            </Text>
          </div>
        </Group>
        <Button
          variant="light"
          size="md"
          leftSection={<IconFlag size={18} />}
          onClick={() => setFinishing(true)}
        >
          Ukončit práci
        </Button>
      </Group>

      {readOnly && <Alert color="gray">Kontrola je uzavřená, výsledky jsou jen pro čtení.</Alert>}

      <Paper withBorder p="md" radius="md">
        <Group justify="space-between" mb={6}>
          <Text fw={700} size="lg" data-testid="progress">
            {scopedProgress.checked} / {scopedProgress.total} zkontrolováno
            {filtered && (
              <Text span c="dimmed" fw={400} size="sm" ml={8}>
                (podle filtru, celkem {progress.checked} / {progress.total})
              </Text>
            )}
          </Text>
          <Group gap="xs">
            <Badge color="green">V pořádku {scopedProgress.ok}</Badge>
            <Badge color="orange">
              Závady {scopedProgress.defect - scopedProgress.outOfService}
            </Badge>
            <Badge color="red">Vyřazeno {scopedProgress.outOfService}</Badge>
          </Group>
        </Group>
        <Progress
          value={scopedProgress.total ? (scopedProgress.checked / scopedProgress.total) * 100 : 0}
          size="xl"
          radius="xl"
        />
      </Paper>

      <SimpleGrid cols={{ base: 2, sm: 4 }}>
        <Button
          size={phone ? 'md' : 'xl'}
          leftSection={<IconQrcode />}
          onClick={() => {
            scanFeedback.unlock();
            setScanning(true);
          }}
        >
          Skenovat
        </Button>
        <Button
          size={phone ? 'md' : 'xl'}
          variant="light"
          leftSection={<IconDialpad />}
          onClick={() => {
            scanFeedback.unlock();
            setPadOpen(true);
          }}
        >
          Číslo
        </Button>
        <Button
          size={phone ? 'md' : 'xl'}
          variant="light"
          leftSection={<IconPlus />}
          disabled={readOnly}
          onClick={() => setNewItem({})}
        >
          Nový artikl
        </Button>
        <Button
          size={phone ? 'md' : 'xl'}
          variant="light"
          leftSection={<IconCamera />}
          onClick={() => setPhotosOpen(true)}
          aria-label="Fotky kontroly"
        >
          {phone ? 'Fotky' : 'Fotky kontroly'}
        </Button>
      </SimpleGrid>

      <Group gap="sm" align="flex-end">
        <SegmentedControl
          size={phone ? 'xs' : 'md'}
          fullWidth={phone}
          value={filter}
          onChange={(v) => setFilter(v as Filter)}
          data={[
            {
              value: 'unchecked',
              label: `${phone ? 'Zbývá' : 'Nezkontrolované'} (${scopedProgress.total - scopedProgress.checked})`,
            },
            { value: 'defects', label: `Závady (${scopedProgress.defect})` },
            { value: 'all', label: `Vše (${scopedProgress.total})` },
          ]}
        />
        <Select
          size="md"
          placeholder="Všechny haly"
          aria-label="Hala"
          clearable
          data={halls}
          value={hallFilter}
          onChange={setHallFilter}
          w={170}
        />
        <Select
          size="md"
          placeholder="Všechny typy"
          aria-label="Typ vybavení"
          clearable
          data={[...new Set(items.map((i) => i.equipmentTypeId))].map((id) => ({
            value: id,
            label: typeById.get(id)?.name ?? '?',
          }))}
          value={typeFilter}
          onChange={setTypeFilter}
          w={200}
        />
        <TextInput
          size="md"
          placeholder="Hledat číslo TZ, označení, QR…"
          aria-label="Hledat"
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="characters"
          spellCheck={false}
          leftSection={<IconSearch size={18} />}
          value={search}
          onChange={(e) => setSearch(e.currentTarget.value)}
          style={{ flex: 1, minWidth: 200 }}
        />
      </Group>

      {visible.length === 0 && (
        <Alert color={filter === 'unchecked' && items.length > 0 ? 'green' : 'gray'}>
          {filter === 'unchecked' && items.length > 0
            ? 'Vše zkontrolováno.'
            : 'Žádné artikly neodpovídají filtru.'}
        </Alert>
      )}
      <Stack gap="lg">
        {groups.map(([group, rows]) => (
          <Stack key={group} gap={6}>
            <Text fw={700} c="dimmed" tt="uppercase" size="sm">
              {group}
            </Text>
            {rows.map((item) => (
              <ItemRow
                key={item.id}
                item={item}
                type={typeById.get(item.equipmentTypeId)}
                pending={pendingItems.has(item.id)}
                onOpen={() => setOpen({ id: item.id, source: 'list' })}
              />
            ))}
          </Stack>
        ))}
      </Stack>

      {scanning && (
        <ScannerOverlay
          paused={open !== null || unknown !== null || newItem !== null}
          progressLabel={`${progress.checked} / ${progress.total}`}
          onCode={(text) => {
            if (!handleCode(text, 'scan')) setUnknown(text);
          }}
          onClose={() => setScanning(false)}
        />
      )}

      <ItemSheet
        inspectionId={inspectionId}
        item={openItem}
        type={openItem ? typeById.get(openItem.equipmentTypeId) : undefined}
        readOnly={readOnly}
        onClose={() => setOpen(null)}
        onSaved={afterSave}
        position={
          cardIndex >= 0
            ? {
                index: cardIndex,
                total: walk.length,
                onMove: (index) => {
                  const target = walk[index];
                  if (target) setOpen({ id: target.id, source: 'list' });
                },
              }
            : undefined
        }
        onCopy={() => {
          if (!openItem) return;
          setNewItem({ copyOf: openItem });
          setOpen(null);
        }}
        onEdit={() => {
          if (!openItem || !open) return;
          setEditing({ item: openItem, source: open.source });
          setOpen(null);
        }}
      />

      <NumberPad
        opened={padOpen}
        onClose={() => setPadOpen(false)}
        tokens={designationKeys}
        onNumber={(digits, confirmed) => {
          const target = parseScanPayload(digits);
          const found = target ? findScannedItem(items, target) : null;
          // While typing, a designation opens only when no longer one starts with it
          // ("AG01" waits while there is an "AG010").
          const wanted = normalizeDesignation(digits);
          const ambiguous =
            !confirmed &&
            target?.kind !== 'digits' &&
            items.some((i) => {
              const key = i.designation ? normalizeDesignation(i.designation) : '';
              return key.length > wanted.length && key.startsWith(wanted);
            });
          if (!found || ambiguous) {
            if (confirmed) scanFeedback.failure();
            return false;
          }
          scanFeedback.success();
          setOpen({ id: found.id, source: 'scan' });
          return true;
        }}
      />

      <Modal
        opened={unknown !== null}
        onClose={() => setUnknown(null)}
        title="Neznámý kód"
        centered
        zIndex={300}
      >
        <Stack>
          <Text>
            Kód <b>{unknown}</b> nepatří žádnému artiklu této kontroly.
          </Text>
          {!readOnly && unknownNumber && withoutNumber.length > 0 && (
            <Stack gap="xs" data-testid="assign-number">
              <Select
                label={`Přiřadit číslo TZ ${unknownNumber} artiklu bez čísla`}
                placeholder="Vyberte artikl"
                searchable
                size="md"
                comboboxProps={{ zIndex: 320 }}
                data={withoutNumber.map((i) => ({
                  value: i.id,
                  label: [
                    i.designation ?? 'bez označení',
                    typeById.get(i.equipmentTypeId)?.name,
                    i.locationPath.join(LOCATION_SEPARATOR),
                  ]
                    .filter(Boolean)
                    .join(' · '),
                }))}
                value={assignTo}
                onChange={setAssignTo}
              />
              <Button size="md" disabled={!assignTo} onClick={() => void assignNumber()}>
                Přiřadit číslo TZ {unknownNumber}
              </Button>
            </Stack>
          )}
          <Group justify="flex-end">
            <Button variant="default" size="md" onClick={() => setUnknown(null)}>
              Pokračovat
            </Button>
            {!readOnly && (
              <Button
                size="md"
                onClick={() => {
                  // A číslo TZ (the label's number) goes to Číslo TZ, anything else is a QR code.
                  setNewItem(
                    unknownNumber
                      ? { itemNumber: unknownNumber }
                      : { qrCode: unknown ?? undefined },
                  );
                  setUnknown(null);
                }}
              >
                {unknownNumber
                  ? `Založit artikl s číslem TZ ${unknownNumber}`
                  : 'Založit artikl s tímto kódem'}
              </Button>
            )}
          </Group>
        </Stack>
      </Modal>

      <Drawer
        opened={newItem !== null}
        onClose={() => setNewItem(null)}
        title="Nový artikl"
        position="right"
        size="min(720px, 100%)"
        zIndex={300}
      >
        {newItem && (
          <ItemForm
            item={null}
            fixedSite
            allowedTypeIds={data.equipmentTypeIds}
            preferredTypeIds={inspectedTypeIds}
            valueSuggestions={valueSuggestions}
            defaults={{
              customerId: data.customerId,
              siteId: data.siteId,
              ...(data.equipmentTypeIds.length === 1
                ? { equipmentTypeId: data.equipmentTypeIds[0] }
                : inspectedTypeIds.length === 1
                  ? { equipmentTypeId: inspectedTypeIds[0] }
                  : {}),
              ...(newItem.copyOf
                ? {
                    equipmentTypeId: newItem.copyOf.equipmentTypeId,
                    ...(newItem.copyOf.locationId ? { locationId: newItem.copyOf.locationId } : {}),
                    fieldValues: newItem.copyOf.fieldValues,
                  }
                : {}),
              ...(newItem.qrCode ? { qrCode: newItem.qrCode } : {}),
              ...(newItem.itemNumber ? { itemNumber: newItem.itemNumber } : {}),
            }}
            onCreateLocation={(parent, name) => createLocation.mutateAsync({ parent, name })}
            onCreate={async (body, locationPath, options) => {
              const number = body.itemNumber ? canonicalItemNumber(body.itemNumber) : null;
              const taken = number && items.find((i) => i.itemNumber === number);
              if (taken) throw new Error(`Číslo TZ ${number} už má jiný artikl.`);
              const key = body.designation ? normalizeDesignation(body.designation) : '';
              const sameDesignation =
                key &&
                items.find((i) => i.designation && normalizeDesignation(i.designation) === key);
              if (sameDesignation) {
                throw new Error(
                  `Označení ${body.designation} už má artikl ${itemLabel(sameDesignation)}.`,
                );
              }
              const created = await createItem.mutateAsync({
                body,
                preview: {
                  id: body.id,
                  // Empty: no číslo TZ (filled in later or never, e.g. racks; ADR-0020).
                  itemNumber: number,
                  designation: body.designation || null,
                  qrCode: body.qrCode || null,
                  equipmentTypeId: body.equipmentTypeId,
                  locationId: body.locationId ?? null,
                  locationPath,
                  fieldValues: body.fieldValues ?? {},
                  status: 'in_service',
                  nextInspectionDate: body.nextInspectionDate ?? null,
                  itemPhotoCount: 0,
                  needsDetails: body.needsDetails ?? false,
                  // Shown only until the server has the item (it computes the real one).
                  intervalMonths: typeById.get(body.equipmentTypeId)?.defaultIntervalMonths ?? 12,
                  result: null,
                },
              });
              if (options?.batch) return;
              notifySaved(`Artikl ${itemLabel(created)} založen v zařízení`);
              // Record its result right away.
              setOpen({ id: created.id, source: 'scan' });
            }}
            onDone={() => setNewItem(null)}
          />
        )}
      </Drawer>

      <Drawer
        opened={editing !== null}
        onClose={() => {
          if (editing) setOpen({ id: editing.item.id, source: editing.source });
          setEditing(null);
        }}
        title={editing ? `Upravit artikl ${itemLabel(editing.item)}` : ''}
        position="right"
        size="min(720px, 100%)"
        zIndex={300}
      >
        {editing && (
          <ItemForm
            item={{
              ...editing.item,
              customerId: data.customerId,
              siteId: data.siteId,
              equipmentTypeName: typeById.get(editing.item.equipmentTypeId)?.name ?? '',
              // Not edited in the field (the office sets the item's own interval).
              inspectionIntervalMonths: null,
              missingFields: [],
              needsDetails: editing.item.needsDetails,
              retired: false,
              createdAt: '',
              updatedAt: '',
              version: 0,
            }}
            fixedSite
            allowedTypeIds={data.equipmentTypeIds}
            preferredTypeIds={inspectedTypeIds}
            valueSuggestions={valueSuggestions}
            onCreateLocation={(parent, name) => createLocation.mutateAsync({ parent, name })}
            onUpdate={async (changes, locationPath) => {
              const { item } = editing;
              const number = changes.itemNumber ? canonicalItemNumber(changes.itemNumber) : null;
              // Empty removes the číslo TZ (the item has none, ADR-0020).
              if (changes.itemNumber && !number) {
                throw new Error('Číslo TZ má 1 až 6 číslic.');
              }
              const taken =
                number && items.find((i) => i.itemNumber === number && i.id !== item.id);
              if (taken) throw new Error(`Číslo TZ ${number} už má jiný artikl.`);
              const key = changes.designation ? normalizeDesignation(changes.designation) : '';
              const sameDesignation =
                key &&
                items.find(
                  (i) =>
                    i.id !== item.id &&
                    i.designation &&
                    normalizeDesignation(i.designation) === key,
                );
              if (sameDesignation) {
                throw new Error(
                  `Označení ${changes.designation} už má artikl ${itemLabel(sameDesignation)}.`,
                );
              }
              await updateItem.mutateAsync({
                id: item.id,
                label: itemLabel(item),
                changes,
                preview: {
                  ...(changes.itemNumber !== undefined ? { itemNumber: number } : {}),
                  ...(changes.designation !== undefined
                    ? { designation: changes.designation || null }
                    : {}),
                  ...(changes.qrCode !== undefined ? { qrCode: changes.qrCode || null } : {}),
                  ...(changes.equipmentTypeId ? { equipmentTypeId: changes.equipmentTypeId } : {}),
                  ...(changes.locationId !== undefined
                    ? { locationId: changes.locationId ?? null, locationPath }
                    : {}),
                  ...(changes.fieldValues ? { fieldValues: changes.fieldValues } : {}),
                  ...(changes.nextInspectionDate !== undefined
                    ? { nextInspectionDate: changes.nextInspectionDate ?? null }
                    : {}),
                },
              });
              notifySaved(
                changes.retired
                  ? `Artikl ${itemLabel(item)} vyřazen z evidence`
                  : `Artikl ${number ?? itemLabel(item)} upraven v zařízení`,
              );
            }}
            onDone={() => {
              setOpen({ id: editing.item.id, source: editing.source });
              setEditing(null);
            }}
          />
        )}
      </Drawer>

      <Drawer
        opened={photosOpen}
        onClose={() => setPhotosOpen(false)}
        title="Fotky kontroly a počty"
        position="right"
        size="min(720px, 100%)"
      >
        <InspectionPhotos
          inspectionId={inspectionId}
          readOnly={readOnly}
          inspection={inspection.data}
          items={items}
          types={types.data ?? []}
        />
      </Drawer>

      <Modal opened={finishing} onClose={() => setFinishing(false)} title="Ukončit práci" centered>
        <Stack>
          <Text>
            {outbox.length === 0
              ? 'Všechny výsledky jsou odeslané na server.'
              : `V zařízení čeká na odeslání ${outbox.length} změn. Odešlou se samy, jakmile bude připojení – aplikaci můžete zavřít.`}{' '}
            Zkontrolováno {progress.checked} z {progress.total}
            {progress.total > progress.checked &&
              `, nezkontrolováno zbývá ${progress.total - progress.checked}`}
            .
          </Text>
          <Text size="sm" c="dimmed">
            Kontrola zůstává otevřená, takže v ní můžete vy i kolegové pokračovat. Uzavře ji
            kancelář.
          </Text>
          <Box>
            <Group justify="flex-end">
              <Button variant="default" size="md" onClick={() => setFinishing(false)}>
                Zpět ke kontrole
              </Button>
              <Button size="md" onClick={() => void navigate({ to: '/teren' })}>
                Odejít
              </Button>
            </Group>
          </Box>
        </Stack>
      </Modal>
    </Stack>
  );
}
