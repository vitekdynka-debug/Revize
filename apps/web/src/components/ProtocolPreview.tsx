import {
  Accordion,
  ActionIcon,
  Alert,
  Badge,
  Button,
  Group,
  Loader,
  Menu,
  Modal,
  MultiSelect,
  Paper,
  SegmentedControl,
  Stack,
  Switch,
  Text,
  Textarea,
} from '@mantine/core';
import { DEFAULT_APPENDIX_COLUMNS, newId, withCheckedAtColumn } from '@revize/shared';
import { IconChevronLeft, IconChevronRight, IconDownload, IconPrinter } from '@tabler/icons-react';
import { useMemo, useRef, useState } from 'react';
import { DEMO, downloadFile, queryString } from '../api/client.js';
import {
  useDeleteFinding,
  useEquipmentTypes,
  useDeletePhoto,
  useFindings,
  useOutbox,
  usePendingPhotos,
  usePhotos,
  useProtocolColumns,
  useProtocolHtml,
  useProtocolIntros,
  useSaveFinding,
  useSaveProtocolIntro,
  useUploadPhoto,
} from '../api/hooks.js';
import { usePhotoEditor } from '../field/PhotoEditor.js';
import { PhotoStrip, useLocalPhotos } from '../field/PhotoStrip.js';
import { notifyError, notifySaved } from '../lib/notify.js';
import { cancelPhoto } from '../offline/outbox.js';
import { pickPhoto, preparePhoto } from '../platform/photos.js';

const COLUMNS_KEY = 'revize.protocol-columns';

/** The last chosen appendix columns of this browser (a convenience, not stored data). */
function loadColumns(): string[] {
  try {
    const saved = JSON.parse(localStorage.getItem(COLUMNS_KEY) ?? 'null') as unknown;
    if (Array.isArray(saved) && saved.every((v) => typeof v === 'string')) return saved;
  } catch {
    // Blocked or broken storage: fall back to the defaults.
  }
  return [...DEFAULT_APPENDIX_COLUMNS];
}

const SHORTEST_KEY = 'revize.protocol.shortest';
const OVERVIEW_KEY = 'revize.protocol.hideOverview';
const UNCHECKED_KEY = 'revize.protocol.hideUnchecked';
const DEFECTS_ONLY_KEY = 'revize.protocol.defectsOnly';
const HIDE_INTRO_KEY = 'revize.protocol.hideIntro';

function loadFlag(key: string): boolean {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

function saveFlag(key: string, value: boolean) {
  try {
    localStorage.setItem(key, value ? '1' : '0');
  } catch {
    // Not remembered, nothing else depends on it.
  }
}

function loadShortest(): boolean {
  try {
    return localStorage.getItem(SHORTEST_KEY) === '1';
  } catch {
    return false;
  }
}

function saveShortest(value: boolean) {
  try {
    localStorage.setItem(SHORTEST_KEY, value ? '1' : '0');
  } catch {
    // Not remembered, nothing else depends on it.
  }
}

function saveColumns(columns: string[]) {
  try {
    localStorage.setItem(COLUMNS_KEY, JSON.stringify(columns));
  } catch {
    // Not remembered, nothing else depends on it.
  }
}

/**
 * The printed columns left to right (with the always present "Datum kontroly"), each movable
 * one place left or right.
 */
function ColumnOrder({
  columns,
  labels,
  onChange,
}: {
  columns: string[];
  labels: Map<string, string>;
  onChange: (next: string[]) => void;
}) {
  const shown = withCheckedAtColumn(columns).filter((key) => labels.has(key));
  if (shown.length < 2) return null;
  const move = (from: number, to: number) => {
    const next = [...shown];
    const [key] = next.splice(from, 1);
    next.splice(to, 0, key!);
    onChange(next);
  };
  return (
    <div>
      <Text size="sm" fw={500}>
        Pořadí sloupců
      </Text>
      <Group gap={6} mt={4} aria-label="Pořadí sloupců přílohy 1">
        {shown.map((key, index) => {
          const label = labels.get(key)!;
          return (
            <Badge
              key={key}
              variant="light"
              size="lg"
              tt="none"
              px={4}
              leftSection={
                <ActionIcon
                  size="sm"
                  variant="subtle"
                  disabled={index === 0}
                  onClick={() => move(index, index - 1)}
                  aria-label={`Posunout ${label} doleva`}
                >
                  <IconChevronLeft size={14} />
                </ActionIcon>
              }
              rightSection={
                <ActionIcon
                  size="sm"
                  variant="subtle"
                  disabled={index === shown.length - 1}
                  onClick={() => move(index, index + 1)}
                  aria-label={`Posunout ${label} doprava`}
                >
                  <IconChevronRight size={14} />
                </ActionIcon>
              }
            >
              {label}
            </Badge>
          );
        })}
      </Group>
    </div>
  );
}

/**
 * The introduction of each type as this protocol prints it, editable for this inspection only
 * ("pracoviště v Hale C1"); the equipment type keeps its text.
 */
function IntroEditor({
  inspectionId,
  typeIds,
  opened,
  editable,
}: {
  inspectionId: string;
  typeIds: string[];
  opened: boolean;
  editable: boolean;
}) {
  const intros = useProtocolIntros(inspectionId, opened, typeIds);
  const entries = (intros.data ?? []).filter((e) => e.text.trim() || editable);
  if (!entries.length) return null;
  return (
    <Accordion variant="contained">
      {entries.map((entry) => (
        <Accordion.Item key={entry.key} value={entry.key}>
          <Accordion.Control>
            {entry.kind === 'instructions'
              ? 'Pokyny k provádění kontrol'
              : 'Úvodní text tohoto protokolu'}{' '}
            – {entry.typeName}
            {entry.custom && (
              <Badge ml="xs" size="sm" variant="light">
                upraveno
              </Badge>
            )}
          </Accordion.Control>
          <Accordion.Panel>
            <IntroField
              key={`${entry.text}:${entry.custom}`}
              inspectionId={inspectionId}
              entry={entry}
              editable={editable}
            />
          </Accordion.Panel>
        </Accordion.Item>
      ))}
    </Accordion>
  );
}

function IntroField({
  inspectionId,
  entry,
  editable,
}: {
  inspectionId: string;
  entry: {
    kind: 'intro' | 'instructions';
    key: string;
    typeName: string;
    text: string;
    custom: boolean;
  };
  editable: boolean;
}) {
  const [text, setText] = useState(entry.text);
  const save = useSaveProtocolIntro(inspectionId);
  // Instructions: the texts set at the equipment types, inserted with a click.
  const types = useEquipmentTypes();
  const presets = (types.data ?? []).filter((t) => t.protocolTemplate.trim());
  const insert = (template: string) =>
    setText((current) => (current.trim() ? `${current.trimEnd()}\n\n${template}` : template));
  const store = (value: string | null) =>
    save.mutate(
      { key: entry.key, text: value },
      {
        onSuccess: () => notifySaved(value === null ? 'Vrácen text typu' : 'Text protokolu uložen'),
        onError: notifyError,
      },
    );
  return (
    <Stack gap="xs">
      <Textarea
        aria-label={`${
          entry.kind === 'instructions' ? 'Pokyny k provádění kontrol' : 'Úvodní text protokolu'
        } – ${entry.typeName}`}
        description={
          editable
            ? 'Platí jen pro tuto kontrolu, text u typu vybavení se nemění. Značky v dvojitých závorkách (počty, datum, haly, {{foto_nalepky}}) se doplní až při tisku, takže zůstanou aktuální; {{pocet Žebřík}} je počet jednoho typu.'
            : 'Uzavřená kontrola: text už nejde upravit.'
        }
        autosize
        minRows={4}
        value={text}
        disabled={!editable}
        onChange={(e) => setText(e.currentTarget.value)}
      />
      {editable && (
        <Group justify="flex-end" gap="xs">
          {entry.kind === 'instructions' && presets.length > 0 && (
            <Menu position="bottom-end">
              <Menu.Target>
                <Button variant="light" mr="auto">
                  Vložit pokyny typu…
                </Button>
              </Menu.Target>
              <Menu.Dropdown>
                {presets.map((t) => (
                  <Menu.Item key={t.id} onClick={() => insert(t.protocolTemplate.trim())}>
                    {t.name}
                  </Menu.Item>
                ))}
              </Menu.Dropdown>
            </Menu>
          )}
          {entry.custom && (
            <Button variant="default" onClick={() => store(null)} loading={save.isPending}>
              Vrátit text typu
            </Button>
          )}
          <Button
            onClick={() => store(text)}
            loading={save.isPending}
            disabled={text === entry.text}
          >
            Uložit pro tento protokol
          </Button>
        </Group>
      )}
    </Stack>
  );
}

/**
 * "Další zjištění" at the end of the defects: free text and photos, e.g. a defect of many pieces
 * of one kind (only while the inspection is open).
 */
function FindingsEditor({
  inspectionId,
  opened,
  editable,
}: {
  inspectionId: string;
  opened: boolean;
  editable: boolean;
}) {
  const findings = useFindings(inspectionId, opened);
  const save = useSaveFinding(inspectionId);
  const list = findings.data ?? [];
  if (!editable && !list.length) return null;
  return (
    <Stack gap="xs">
      <Text fw={600}>Další zjištění (na konec závad)</Text>
      {list.map((finding, index) => (
        <FindingField
          key={finding.id}
          inspectionId={inspectionId}
          finding={finding}
          index={index}
          editable={editable}
        />
      ))}
      {editable && (
        <Button
          variant="light"
          style={{ alignSelf: 'flex-start' }}
          loading={save.isPending}
          onClick={() => save.mutate({ id: newId(), text: '' }, { onError: notifyError })}
        >
          Přidat zjištění
        </Button>
      )}
    </Stack>
  );
}

function FindingField({
  inspectionId,
  finding,
  index,
  editable,
}: {
  inspectionId: string;
  finding: { id: string; text: string };
  index: number;
  editable: boolean;
}) {
  const [text, setText] = useState(finding.text);
  const save = useSaveFinding(inspectionId);
  const remove = useDeleteFinding(inspectionId);
  const photos = usePhotos({ inspectionId });
  const pending = usePendingPhotos({ owner: 'inspection', inspectionId });
  const local = useLocalPhotos(
    useMemo(() => pending.filter((p) => p.findingId === finding.id), [pending, finding.id]),
  );
  const upload = useUploadPhoto();
  const deletePhoto = useDeletePhoto();
  const editor = usePhotoEditor();
  const add = async () => {
    const file = await pickPhoto();
    if (!file) return;
    const edit = await editor.edit(file);
    if (!edit) return;
    try {
      await upload.mutateAsync({
        id: newId(),
        file: await preparePhoto(file, edit),
        owner: 'inspection',
        inspectionId,
        purpose: 'finding',
        findingId: finding.id,
        takenAt: new Date().toISOString(),
      });
    } catch (error) {
      notifyError(error);
    }
  };
  return (
    <Paper withBorder p="sm">
      {editor.editor}
      <Stack gap="xs">
        <Textarea
          label={`Zjištění ${index + 1}`}
          placeholder="Např. Na 12 vozících chybí brzda kolečka – doplnit."
          autosize
          minRows={2}
          value={text}
          disabled={!editable}
          onChange={(e) => setText(e.currentTarget.value)}
          onBlur={() => {
            if (text !== finding.text)
              save.mutate({ id: finding.id, text }, { onError: notifyError });
          }}
        />
        <PhotoStrip
          title="Fotky zjištění"
          photos={(photos.data ?? []).filter((p) => p.findingId === finding.id)}
          local={local}
          busy={upload.isPending}
          disabled={!editable}
          onAdd={() => void add()}
          onDeleteLocal={(p) => void cancelPhoto(p.id)}
          onDelete={(p) => {
            if (window.confirm('Smazat fotku?'))
              deletePhoto.mutate({ id: p.id }, { onError: notifyError });
          }}
        />
        {editable && (
          <Button
            variant="subtle"
            color="red"
            size="compact-sm"
            style={{ alignSelf: 'flex-end' }}
            onClick={() => {
              if (window.confirm('Smazat zjištění i s jeho fotkami?'))
                remove.mutate({ id: finding.id }, { onError: notifyError });
            }}
          >
            Smazat zjištění
          </Button>
        )}
      </Stack>
    </Paper>
  );
}

export interface ProtocolPreviewProps {
  inspectionId: string;
  fileName: string;
  /** Equipment types of the inspection: a protocol can be made for one type only. */
  /** `riskLevels`: the type rates defects green/yellow/red (racks). */
  types: { id: string; name: string; riskLevels?: boolean }[];
  opened: boolean;
  onClose: () => void;
  /** The introductions can be edited for this inspection (open, may perform inspections). */
  editable?: boolean;
}

/**
 * The protocol exactly as it will be printed, with PDF download (made by the server) and
 * printing from the browser – in the demo printing is the way to get a PDF.
 */
export function ProtocolPreview({
  inspectionId,
  fileName,
  types,
  opened,
  onClose,
  editable = false,
}: ProtocolPreviewProps) {
  /** Types in the protocol: empty = all types of the inspection in one protocol. */
  const [typeIds, setTypeIds] = useState<string[]>([]);
  const columnOptions = useProtocolColumns(inspectionId, opened, typeIds);
  const columnLabels = new Map((columnOptions.data ?? []).map((c) => [c.key, c.label]));
  const [withList, setWithList] = useState(false);
  /** Defects with cards and photos: all, red and yellow, or only red. */
  const [defects, setDefects] = useState<'all' | 'red-amber' | 'red'>('all');
  const [columns, setColumns] = useState<string[]>(loadColumns);
  const changeColumns = (next: string[]) => {
    setColumns(next);
    saveColumns(next);
  };
  const [shortest, setShortest] = useState(loadShortest);
  // The inspection's own photos (Fotodokumentace) are sometimes only for the office.
  const [hideOverview, setHideOverview] = useState(() => loadFlag(OVERVIEW_KEY));
  const [hideUnchecked, setHideUnchecked] = useState(() => loadFlag(UNCHECKED_KEY));
  const [defectsOnly, setDefectsOnly] = useState(() => loadFlag(DEFECTS_ONLY_KEY));
  const [hideIntro, setHideIntro] = useState(() => loadFlag(HIDE_INTRO_KEY));
  // The choice of red / yellow defects only applies to types with risk levels (racks).
  const hasRiskLevels = types.some(
    (t) => (!typeIds.length || typeIds.includes(t.id)) && t.riskLevels,
  );
  const shownDefects = hasRiskLevels ? defects : 'all';
  const html = useProtocolHtml(
    inspectionId,
    typeIds,
    opened,
    columns,
    withList,
    shownDefects,
    shortest,
    hideOverview,
    hideUnchecked,
    defectsOnly,
    hideIntro,
  );
  const frame = useRef<HTMLIFrameElement>(null);
  const [downloading, setDownloading] = useState(false);
  const base = fileName.replace(/\.pdf$/, '');
  const download = (file: string, query: Record<string, string>, name: string) => {
    setDownloading(true);
    downloadFile(
      `/inspections/${inspectionId}/${file}${queryString({
        equipmentTypeIds: typeIds.join(',') || undefined,
        columns: columns.join(',') || undefined,
        appendix: withList ? 'always' : undefined,
        defects: shownDefects === 'all' ? undefined : shownDefects,
        size: shortest ? 'shortest' : undefined,
        overview: hideOverview ? 'hide' : undefined,
        unchecked: hideUnchecked ? 'hide' : undefined,
        items: defectsOnly ? 'defects' : undefined,
        intro: hideIntro ? 'hide' : undefined,
        ...query,
      })}`,
      name,
    )
      .catch(notifyError)
      .finally(() => setDownloading(false));
  };
  // Results and photos still in this device's outbox are not in the protocol yet.
  const unsent = useOutbox().length;

  return (
    <Modal opened={opened} onClose={onClose} title="Protokol kontroly" size="min(1000px, 100%)">
      <Stack>
        {unsent > 0 && (
          <Alert color="orange">
            V tomto zařízení čeká na odeslání {unsent} změn z terénu (výsledky, fotky). Do protokolu
            se dostanou, až se odešlou.
          </Alert>
        )}
        <Group justify="space-between">
          {types.length > 1 ? (
            <MultiSelect
              label="Typy vybavení v protokolu"
              placeholder="Všechny typy v jednom protokolu"
              w={360}
              data={types.map((t) => ({ value: t.id, label: t.name }))}
              value={typeIds}
              onChange={setTypeIds}
              clearable
            />
          ) : (
            <span />
          )}
          <Group>
            <Button
              variant="default"
              leftSection={<IconPrinter size={18} />}
              disabled={!html.data}
              onClick={() => frame.current?.contentWindow?.print()}
            >
              {DEMO ? 'Tisk / uložit jako PDF' : 'Tisk'}
            </Button>
            <Menu position="bottom-end">
              <Menu.Target>
                <Button leftSection={<IconDownload size={18} />} loading={downloading}>
                  Stáhnout
                </Button>
              </Menu.Target>
              <Menu.Dropdown>
                {!DEMO && (
                  <>
                    <Menu.Item onClick={() => download('protocol.pdf', {}, `${base}.pdf`)}>
                      PDF (A4)
                    </Menu.Item>
                    {types.length > 1 && typeIds.length !== 1 && (
                      <Menu.Item
                        onClick={() => download('protocols.zip', {}, `${base}-podle-typu.zip`)}
                      >
                        PDF – každý typ zvlášť (ZIP)
                      </Menu.Item>
                    )}
                    <Menu.Item
                      onClick={() =>
                        download('protocol.pdf', { layout: 'two-up' }, `${base}-2-na-list.pdf`)
                      }
                    >
                      PDF – 2 strany na list (A4 na šířku)
                    </Menu.Item>
                  </>
                )}
                <Menu.Item onClick={() => download('protocol.docx', {}, `${base}.docx`)}>
                  Word (DOCX)
                </Menu.Item>
                <Menu.Divider />
                <Menu.Label>Jen příloha 1 – tabulka vybavení</Menu.Label>
                {!DEMO && (
                  <Menu.Item
                    onClick={() =>
                      download(
                        'protocol.pdf',
                        { part: 'appendix' },
                        `${base.replace(/^protokol/, 'priloha-1')}.pdf`,
                      )
                    }
                  >
                    Příloha 1 – PDF
                  </Menu.Item>
                )}
                <Menu.Item
                  onClick={() =>
                    download(
                      'protocol.docx',
                      { part: 'appendix' },
                      `${base.replace(/^protokol/, 'priloha-1')}.docx`,
                    )
                  }
                >
                  Příloha 1 – Word
                </Menu.Item>
              </Menu.Dropdown>
            </Menu>
          </Group>
        </Group>
        <Stack gap={6}>
          <Text size="sm" c="dimmed">
            Když se tabulka vybavení nevejde na první stranu, protokol na ni jen odkáže a vytiskne
            ji jako Přílohu 1 na A4 na šířku se zvolenými sloupci. Fotky mají kolem 5 cm, dokud má
            protokol nejvýš 8 stran, jinak se zmenší.
          </Text>
          <Switch
            label="Co nejkratší protokol"
            description="Nejmenší fotky (3,5 cm) a víc sloupců závad, i když by se protokol vešel do 8 stran."
            checked={shortest}
            onChange={(e) => {
              setShortest(e.currentTarget.checked);
              saveShortest(e.currentTarget.checked);
            }}
          />
          <Switch
            label="Kontrola pracovišť (úvodní text)"
            description="Úvodní text za tabulkou s datem: tiskne se u typů s kontrolou pracovišť (vozíky, vybavení pracovišť). Vypnuté: protokol bez úvodu."
            checked={!hideIntro}
            onChange={(e) => {
              setHideIntro(!e.currentTarget.checked);
              saveFlag(HIDE_INTRO_KEY, !e.currentTarget.checked);
            }}
          />
          <Switch
            label="Jen vybavení se závadou"
            description="Pro firmy, které evidují jen závadné kusy: tabulky jen se závadami a věta, kolik kusů bylo zkontrolováno celkem (zadáte u kontroly)."
            checked={defectsOnly}
            onChange={(e) => {
              setDefectsOnly(e.currentTarget.checked);
              saveFlag(DEFECTS_ONLY_KEY, e.currentTarget.checked);
            }}
          />
          <Switch
            label="Nezkontrolované v tabulce"
            description="Artikly bez výsledku v tabulce vybavení i v příloze 1. Vypnuté: jen zkontrolované."
            checked={!hideUnchecked}
            onChange={(e) => {
              setHideUnchecked(!e.currentTarget.checked);
              saveFlag(UNCHECKED_KEY, !e.currentTarget.checked);
            }}
          />
          <Switch
            label="Fotodokumentace kontroly"
            description="Celkové fotky kontroly (hala, přístup) na konci protokolu. Vypnuté: zůstanou jen u vás."
            checked={!hideOverview}
            onChange={(e) => {
              setHideOverview(!e.currentTarget.checked);
              saveFlag(OVERVIEW_KEY, !e.currentTarget.checked);
            }}
          />
          {hasRiskLevels && (
            <SegmentedControl
              aria-label="Závady regálů s fotkami v protokolu"
              data={[
                { value: 'all', label: 'Všechny závady' },
                { value: 'red-amber', label: 'Červené a žluté' },
                { value: 'red', label: 'Jen červené' },
              ]}
              value={defects}
              onChange={(v) => setDefects(v as typeof defects)}
            />
          )}
          <Switch
            label="Tabulku vybavení vždy jako Přílohu 1"
            checked={withList}
            onChange={(e) => setWithList(e.currentTarget.checked)}
          />
          <MultiSelect
            label="Sloupce přílohy 1"
            description="Pořadí změníte šipkami níže. Výběr se zapamatuje."
            data={(columnOptions.data ?? []).map((c) => ({ value: c.key, label: c.label }))}
            // Only what this protocol can print (fields of its types); columns remembered from
            // other protocols stay remembered but are not shown.
            value={columns.filter((key) => columnLabels.has(key))}
            onChange={(next) =>
              changeColumns([...next, ...columns.filter((key) => !columnLabels.has(key))])
            }
            searchable
            clearable
          />
          <ColumnOrder
            columns={columns}
            labels={columnLabels}
            onChange={(next) =>
              changeColumns([...next, ...columns.filter((key) => !columnLabels.has(key))])
            }
          />
          <IntroEditor
            inspectionId={inspectionId}
            typeIds={typeIds}
            opened={opened}
            editable={editable}
          />
          <FindingsEditor inspectionId={inspectionId} opened={opened} editable={editable} />
        </Stack>
        {html.isPending && <Loader m="xl" />}
        {html.error && <Alert color="red">{html.error.message}</Alert>}
        {html.data && (
          <iframe
            ref={frame}
            title="Náhled protokolu"
            srcDoc={html.data}
            style={{
              width: '100%',
              height: '75vh',
              border: '1px solid var(--mantine-color-gray-3)',
              background: 'white',
            }}
          />
        )}
      </Stack>
    </Modal>
  );
}
