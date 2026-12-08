import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Checkbox,
  Group,
  Loader,
  Modal,
  Paper,
  SegmentedControl,
  Select,
  SimpleGrid,
  Stack,
  Table,
  Text,
  TextInput,
  Textarea,
  Title,
} from '@mantine/core';
import {
  LOCATION_SEPARATOR,
  addMonths,
  checkDayOf,
  checkDays,
  localDay,
  normalizeDesignation,
  outcomeLabel,
  severityOf,
  type InspectionResult,
  itemLabel,
  itemTypeLabel,
} from '@revize/shared';
import {
  IconFileText,
  IconLock,
  IconLockOpen,
  IconPencil,
  IconSearch,
  IconTrash,
} from '@tabler/icons-react';
import { useNavigate, useParams } from '@tanstack/react-router';
import { modals } from '@mantine/modals';
import { useMemo, useState, type FormEvent } from 'react';
import {
  useCloseInspection,
  useClosePreview,
  useEquipmentTypes,
  useInspection,
  useInspectionItems,
  useMe,
  useReopenInspection,
  useDeleteInspection,
  useSetPhotosInProtocol,
} from '../api/hooks.js';
import { ExportMenu } from '../components/ExportMenu.js';
import { InspectionItemDrawer } from '../components/InspectionItemDrawer.js';
import { AnchorLink, ButtonLink } from '../components/links.js';
import { InspectionPhotosSection } from '../components/InspectionPhotosSection.js';
import { ProtocolPreview } from '../components/ProtocolPreview.js';
import { formatDate, formatDateTime } from '../lib/format.js';
import { notifyError, notifySaved } from '../lib/notify.js';
import { DateField } from '../components/DateField.js';

type Filter = 'all' | 'ok' | 'defects' | 'outOfService' | 'unchecked';

const SEVERITY_COLOR = { green: 'teal', amber: 'yellow', red: 'red' } as const;
const color = (r: InspectionResult, riskLevels = true) => {
  const severity = severityOf(r);
  if (!riskLevels) return severity === 'green' ? 'yellow' : severity ? 'red' : 'green';
  return severity ? SEVERITY_COLOR[severity] : 'green';
};

function CloseForm({
  inspectionId,
  unchecked,
  defaultNext,
  onDone,
}: {
  inspectionId: string;
  unchecked: number;
  /** Inspection date + the shortest interval of the types in the inspection. */
  defaultNext: string;
  onDone: () => void;
}) {
  const close = useCloseInspection();
  const preview = useClosePreview(inspectionId);
  // Empty: every item by its own interval; a date: the same date for all.
  const [date, setDate] = useState('');
  const [note, setNote] = useState('');
  const submit = (event: FormEvent) => {
    event.preventDefault();
    close.mutate(
      { id: inspectionId, nextInspectionDate: date || null, note },
      {
        onSuccess: () => {
          notifySaved('Kontrola uzavřena');
          onDone();
        },
        onError: notifyError,
      },
    );
  };
  return (
    <form onSubmit={submit} noValidate>
      <Stack>
        {unchecked > 0 && (
          <Alert color="orange">
            {unchecked} artiklů zůstalo nezkontrolovaných. V protokolu budou uvedené jako
            nezkontrolované a jejich datum příští kontroly se nezmění.
          </Alert>
        )}
        <Text size="sm">
          Po uzavření nejde výsledky měnit. Zkontrolované artikly dostanou datum příští kontroly.
        </Text>
        {preview.data?.deletesPreviousDefectPhotos && preview.data.previousDefectPhotos > 0 && (
          <Alert color="orange" title="Smažou se starší fotky závad">
            Uzavřením se ze serveru smaže {preview.data.previousDefectPhotos} fotek závad z
            předchozích kontrol těchto artiklů (nahradí je fotky této kontroly). Pokud je ještě
            nemáte zálohované, stáhněte je u předchozí kontroly přes Export → Fotky (ZIP). Vypnout
            to jde v Nastavení.
          </Alert>
        )}
        <DateField
          label="Příští kontrola pro všechny artikly (nepovinné)"
          description={`Prázdné = každý artikl podle svého intervalu (artikl, hala, provozovna, typ vybavení) – nejbližší ${formatDate(defaultNext)}. Vyplněné datum platí pro všechny.`}
          placeholder={formatDate(defaultNext)}
          value={date}
          onChange={setDate}
        />
        <Textarea
          label="Poznámka do protokolu"
          autosize
          minRows={2}
          value={note}
          onChange={(e) => setNote(e.currentTarget.value)}
        />
        <Group justify="flex-end">
          <Button type="submit" loading={close.isPending} leftSection={<IconLock size={18} />}>
            Uzavřít kontrolu
          </Button>
        </Group>
      </Stack>
    </form>
  );
}

function ReopenForm({ inspectionId, onDone }: { inspectionId: string; onDone: () => void }) {
  const reopen = useReopenInspection();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (reason.trim().length < 3) return setError('Uveďte důvod znovuotevření');
    reopen.mutate(
      { id: inspectionId, reason },
      {
        onSuccess: () => {
          notifySaved('Kontrola je znovu otevřená');
          onDone();
        },
        onError: (e) => setError(e.fieldErrors().reason ?? e.message),
      },
    );
  };
  return (
    <form onSubmit={submit} noValidate>
      <Stack>
        <Text size="sm">
          Znovuotevření se zapíše do auditu. Data příští kontroly artiklů zůstávají, přepočítají se
          při dalším uzavření.
        </Text>
        <Textarea
          label="Důvod"
          required
          autosize
          minRows={2}
          data-autofocus
          value={reason}
          error={error}
          onChange={(e) => {
            setReason(e.currentTarget.value);
            setError(null);
          }}
        />
        <Group justify="flex-end">
          <Button type="submit" loading={reopen.isPending} leftSection={<IconLockOpen size={18} />}>
            Znovu otevřít
          </Button>
        </Group>
      </Stack>
    </form>
  );
}

export function InspectionDetailPage() {
  const { inspectionId } = useParams({ from: '/app/kontroly/$inspectionId' });
  const inspection = useInspection(inspectionId);
  const items = useInspectionItems(inspectionId);
  const types = useEquipmentTypes(true);
  const me = useMe();
  const [filter, setFilter] = useState<Filter>('all');
  const [hall, setHall] = useState<string | null>(null);
  const [typeFilter, setTypeFilter] = useState<string | null>(null);
  const [inspector, setInspector] = useState<string | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [dialog, setDialog] = useState<'close' | 'reopen' | 'protocol' | null>(null);
  const can = (p: string) => me.data?.permissions.includes(p as never) ?? false;
  const typeName = useMemo(
    () => new Map((types.data ?? []).map((t) => [t.id, t.name])),
    [types.data],
  );
  const riskLevels = useMemo(
    () => new Map((types.data ?? []).map((t) => [t.id, t.riskLevels])),
    [types.data],
  );
  const photosInProtocol = useSetPhotosInProtocol(inspectionId);
  const remove = useDeleteInspection();
  const navigate = useNavigate();
  const confirmDelete = () =>
    modals.openConfirmModal({
      title: 'Smazat kontrolu?',
      children: (
        <Text size="sm">
          Kontrola se smaže i se všemi výsledky a fotkami závad (např. zkušební kontrola). Nejde to
          vrátit zpět. Artikly v evidenci zůstanou; datum příští kontroly ani vyřazení z provozu,
          které kontrola zapsala, se nemění. Smazání se zapíše do historie změn.
        </Text>
      ),
      labels: { confirm: 'Smazat kontrolu', cancel: 'Zrušit' },
      confirmProps: { color: 'red' },
      onConfirm: () =>
        remove.mutate(inspectionId, {
          onSuccess: () => {
            notifySaved('Kontrola smazána');
            void navigate({ to: '/kontroly' });
          },
          onError: notifyError,
        }),
    });
  const [openItemId, setOpenItemId] = useState<string | null>(null);
  const typeById = useMemo(() => new Map((types.data ?? []).map((t) => [t.id, t])), [types.data]);

  if (inspection.isPending || items.isPending) return <Loader />;
  if (inspection.error) return <Alert color="red">{inspection.error.message}</Alert>;
  const data = inspection.data;
  const all = items.data ?? [];
  // Hall, type, technician, day and search narrow the list; the counts of the result filter
  // follow them (like in the field).
  const query = normalizeDesignation(search);
  const text = search.trim().toLocaleLowerCase('cs');
  const scoped = all.filter(
    (i) =>
      (!hall || (i.locationPath[0] ?? 'Bez umístění') === hall) &&
      (!typeFilter || i.equipmentTypeId === typeFilter) &&
      (!inspector || i.result?.recordedByName === inspector) &&
      (!day || (i.result && localDay(i.result.checkedAt) === day)) &&
      (!text ||
        (i.itemNumber?.includes(text.replace(/^0+/, '')) ?? false) ||
        (!!query && !!i.designation && normalizeDesignation(i.designation).includes(query)) ||
        (i.result?.defectDescription?.toLocaleLowerCase('cs').includes(text) ?? false)),
  );
  const outcomeOf = (i: (typeof all)[number]): Filter =>
    !i.result
      ? 'unchecked'
      : i.result.outcome === 'ok'
        ? 'ok'
        : i.result.takenOutOfService
          ? 'outOfService'
          : 'defects';
  const count = (f: Filter) =>
    f === 'all'
      ? scoped.length
      : f === 'defects'
        ? scoped.filter((i) => i.result?.outcome === 'defect').length
        : scoped.filter((i) => outcomeOf(i) === f).length;
  const rows = scoped.filter(
    (i) =>
      filter === 'all' ||
      (filter === 'defects' ? i.result?.outcome === 'defect' : outcomeOf(i) === filter),
  );
  const filtered = scoped.length !== all.length;
  const p = data.progress;
  const open = data.status === 'open';
  // The earliest next inspection by the items' intervals (item → location → site → type).
  const interval = Math.min(...(items.data ?? []).map((i) => i.intervalMonths));
  // The nearest next date: each checked item from the day it was checked (as closing sets it).
  const checkedNext = (items.data ?? [])
    .filter((i) => i.result)
    .map((i) => addMonths(checkDayOf(data.inspectionDate, i.result!.checkedAt), i.intervalMonths))
    .sort();
  const defaultNext =
    checkedNext[0] ?? addMonths(data.inspectionDate, Number.isFinite(interval) ? interval : 12);

  return (
    <Stack>
      <AnchorLink to="/kontroly" size="sm">
        ← Kontroly
      </AnchorLink>
      <Group justify="space-between" align="flex-start">
        <div>
          <Group gap="sm">
            <Title order={2}>{data.siteName}</Title>
            <Badge color={open ? 'blue' : 'gray'} size="lg">
              {open ? 'Otevřená' : 'Uzavřená'}
            </Badge>
          </Group>
          <Text c="dimmed">
            {data.customerName} · {formatDate(data.inspectionDate)} ·{' '}
            {data.inspectors.map((i) => i.displayName).join(', ')}
          </Text>
        </div>
        <Group>
          <Button
            variant="light"
            leftSection={<IconFileText size={18} />}
            onClick={() => setDialog('protocol')}
          >
            Protokol
          </Button>
          <ExportMenu inspection={data} />
          {open && can('inspection.perform') && (
            <ButtonLink
              variant="default"
              to="/teren/kontrola/$inspectionId"
              params={{ inspectionId }}
            >
              Otevřít v terénu
            </ButtonLink>
          )}
          {open && can('inspection.close') && (
            <Button leftSection={<IconLock size={18} />} onClick={() => setDialog('close')}>
              Uzavřít kontrolu
            </Button>
          )}
          {can('inspection.delete') && (
            <Button
              variant="subtle"
              color="red"
              leftSection={<IconTrash size={18} />}
              loading={remove.isPending}
              onClick={confirmDelete}
            >
              Smazat kontrolu
            </Button>
          )}
          {!open && can('inspection.reopen') && (
            <Button
              variant="default"
              leftSection={<IconLockOpen size={18} />}
              onClick={() => setDialog('reopen')}
            >
              Znovu otevřít
            </Button>
          )}
        </Group>
      </Group>

      <SimpleGrid cols={{ base: 2, sm: 5 }}>
        {[
          ['Zkontrolováno', `${p.checked} / ${p.total}`],
          ['V pořádku', p.ok],
          ['Se závadou', p.defect - p.outOfService],
          ['Vyřazeno z provozu', p.outOfService],
          [
            'Příští kontrola',
            data.nextInspectionDate
              ? formatDate(data.nextInspectionDate)
              : `${formatDate(defaultNext)} (podle intervalu)`,
          ],
        ].map(([label, value]) => (
          <Paper key={label} withBorder p="sm">
            <Text size="xs" c="dimmed">
              {label}
            </Text>
            <Text fw={700} size="lg">
              {value}
            </Text>
          </Paper>
        ))}
      </SimpleGrid>
      {data.note && <Alert color="gray">{data.note}</Alert>}
      <InspectionPhotosSection
        inspection={data}
        items={all}
        types={types.data ?? []}
        editable={open && can('inspection.perform')}
      />

      <Group gap="sm" align="flex-end" data-testid="inspection-filters">
        <Select
          label="Hala"
          placeholder="Všechny"
          clearable
          w={170}
          data={[...new Set(all.map((i) => i.locationPath[0] ?? 'Bez umístění'))].sort((a, b) =>
            a.localeCompare(b, 'cs'),
          )}
          value={hall}
          onChange={setHall}
        />
        <Select
          label="Typ vybavení"
          placeholder="Všechny"
          clearable
          w={200}
          data={[...new Set(all.map((i) => i.equipmentTypeId))].map((id) => ({
            value: id,
            label: typeName.get(id) ?? '?',
          }))}
          value={typeFilter}
          onChange={setTypeFilter}
        />
        <Select
          label="Technik"
          placeholder="Všichni"
          clearable
          w={170}
          data={[...new Set(all.flatMap((i) => (i.result ? [i.result.recordedByName] : [])))].sort(
            (a, b) => a.localeCompare(b, 'cs'),
          )}
          value={inspector}
          onChange={setInspector}
        />
        <Select
          label="Den kontroly"
          placeholder="Všechny"
          clearable
          w={150}
          data={checkDays(all, data.inspectionDate)
            .filter((d) => all.some((i) => i.result && localDay(i.result.checkedAt) === d))
            .map((d) => ({ value: d, label: formatDate(d) }))}
          value={day}
          onChange={setDay}
        />
        <TextInput
          label="Hledat"
          placeholder="Číslo TZ, označení, popis závady"
          leftSection={<IconSearch size={16} />}
          style={{ flex: 1, minWidth: 200 }}
          value={search}
          onChange={(e) => setSearch(e.currentTarget.value)}
        />
      </Group>
      <Group gap="sm">
        <SegmentedControl
          w="fit-content"
          value={filter}
          onChange={(v) => setFilter(v as Filter)}
          data={[
            { value: 'all', label: `Vše (${count('all')})` },
            { value: 'ok', label: `V pořádku (${count('ok')})` },
            { value: 'defects', label: `Závady (${count('defects')})` },
            { value: 'outOfService', label: `Vyřazené (${count('outOfService')})` },
            { value: 'unchecked', label: `Nezkontrolované (${count('unchecked')})` },
          ]}
        />
        {filtered && (
          <Button
            variant="subtle"
            size="xs"
            onClick={() => {
              setHall(null);
              setTypeFilter(null);
              setInspector(null);
              setDay(null);
              setSearch('');
            }}
          >
            Zrušit filtry
          </Button>
        )}
      </Group>
      <Table data-testid="inspection-results">
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Číslo TZ</Table.Th>
            <Table.Th>Označení</Table.Th>
            <Table.Th>Typ</Table.Th>
            <Table.Th>Umístění</Table.Th>
            <Table.Th>Výsledek</Table.Th>
            <Table.Th>Závada</Table.Th>
            <Table.Th>Zapsal</Table.Th>
            <Table.Th>Fotky</Table.Th>
            <Table.Th aria-label="Upravit" />
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {rows.map((i) => (
            <Table.Tr
              key={i.id}
              style={{ cursor: 'pointer' }}
              onClick={() => setOpenItemId(i.id)}
              data-testid={`result-row-${i.itemNumber ?? i.designation ?? i.id}`}
            >
              <Table.Td ff="monospace" fw={700}>
                {i.itemNumber ?? '–'}
              </Table.Td>
              <Table.Td fw={600}>{i.designation ?? ''}</Table.Td>
              <Table.Td>{itemTypeLabel(typeById.get(i.equipmentTypeId), i.fieldValues)}</Table.Td>
              <Table.Td>{i.locationPath.join(LOCATION_SEPARATOR) || '–'}</Table.Td>
              <Table.Td>
                {i.result ? (
                  <Badge color={color(i.result, riskLevels.get(i.equipmentTypeId))}>
                    {outcomeLabel(i.result, riskLevels.get(i.equipmentTypeId))}
                  </Badge>
                ) : (
                  <Text size="sm" c="dimmed">
                    Nezkontrolováno
                  </Text>
                )}
              </Table.Td>
              <Table.Td>
                {i.result?.defectDescription}
                {i.result && !i.result.includeInProtocol && (
                  <Text size="xs" c="dimmed">
                    Není v protokolu
                  </Text>
                )}
              </Table.Td>
              <Table.Td>
                {i.result && (
                  <Text size="sm">
                    {i.result.recordedByName}
                    <br />
                    <Text span size="xs" c="dimmed">
                      {formatDateTime(i.result.recordedAt)}
                    </Text>
                  </Text>
                )}
              </Table.Td>
              <Table.Td>
                {(i.result?.photoCount ?? 0) + i.itemPhotoCount || ''}
                {i.result?.outcome === 'defect' && i.result.photoCount > 0 && (
                  <Checkbox
                    onClick={(e) => e.stopPropagation()}
                    mt={4}
                    size="xs"
                    label="do protokolu"
                    aria-label={`Fotky ${itemLabel(i)} do protokolu`}
                    checked={i.result.photosInProtocol}
                    disabled={!open || !can('inspection.perform')}
                    onChange={(e) =>
                      photosInProtocol.mutate(
                        { itemId: i.id, photosInProtocol: e.currentTarget.checked },
                        { onError: notifyError },
                      )
                    }
                  />
                )}
              </Table.Td>
              <Table.Td>
                <ActionIcon variant="subtle" aria-label={`Upravit ${itemLabel(i)}`}>
                  <IconPencil size={18} />
                </ActionIcon>
              </Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>

      <InspectionItemDrawer
        inspectionId={inspectionId}
        item={(items.data ?? []).find((i) => i.id === openItemId) ?? null}
        type={typeById.get(
          (items.data ?? []).find((i) => i.id === openItemId)?.equipmentTypeId ?? '',
        )}
        editable={open && can('inspection.perform')}
        position={{
          index: rows.findIndex((r) => r.id === openItemId),
          total: rows.length,
          onMove: (index) => setOpenItemId(rows[index]!.id),
        }}
        onClose={() => setOpenItemId(null)}
      />
      <Modal opened={dialog === 'close'} onClose={() => setDialog(null)} title="Uzavřít kontrolu">
        <CloseForm
          inspectionId={inspectionId}
          unchecked={p.total - p.checked}
          defaultNext={defaultNext}
          onDone={() => setDialog(null)}
        />
      </Modal>
      <Modal
        opened={dialog === 'reopen'}
        onClose={() => setDialog(null)}
        title="Znovu otevřít kontrolu"
      >
        <ReopenForm inspectionId={inspectionId} onDone={() => setDialog(null)} />
      </Modal>
      <ProtocolPreview
        inspectionId={inspectionId}
        fileName={`protokol-${data.inspectionDate}.pdf`}
        types={[...new Set((items.data ?? []).map((i) => i.equipmentTypeId))].map((id) => ({
          id,
          name: typeName.get(id) ?? '?',
          riskLevels: riskLevels.get(id) ?? true,
        }))}
        opened={dialog === 'protocol'}
        editable={open && can('inspection.perform')}
        onClose={() => setDialog(null)}
      />
    </Stack>
  );
}
