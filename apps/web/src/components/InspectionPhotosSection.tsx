import { Paper, Stack, Title } from '@mantine/core';
import {
  newId,
  protocolCategories,
  type EquipmentType,
  type Inspection,
  type InspectionItem,
  type Photo,
} from '@revize/shared';
import { useQueryClient } from '@tanstack/react-query';
import {
  useDeletePhoto,
  usePhotos,
  useSaveCheckedCount,
  useSetPhotoPurpose,
  useUploadPhoto,
} from '../api/hooks.js';
import { usePhotoEditor } from '../field/PhotoEditor.js';
import { PhotoStrip } from '../field/PhotoStrip.js';
import { notifyError, notifySaved } from '../lib/notify.js';
import { pickPhoto, preparePhoto } from '../platform/photos.js';
import { CheckedCounts } from './CheckedCounts.js';

/**
 * Office: photos of the inspection as a whole, the label photo (`{{foto_nalepky}}`) and how many
 * pieces of each type were checked (`{{pocet_zkontrolovanych}}`).
 */
export function InspectionPhotosSection({
  inspection,
  items,
  types,
  editable,
}: {
  inspection: Inspection;
  items: InspectionItem[];
  types: EquipmentType[];
  editable: boolean;
}) {
  const photos = usePhotos({ inspectionId: inspection.id });
  const upload = useUploadPhoto();
  const remove = useDeletePhoto();
  const purpose = useSetPhotoPurpose();
  const saveCount = useSaveCheckedCount(inspection.id);
  const editor = usePhotoEditor();
  const client = useQueryClient();
  const all = photos.data ?? [];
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

  const add = async (label: boolean) => {
    const file = await pickPhoto();
    if (!file) return;
    const edit = await editor.edit(file);
    if (!edit) return;
    try {
      await upload.mutateAsync({
        id: newId(),
        file: await preparePhoto(file, edit),
        owner: 'inspection',
        inspectionId: inspection.id,
        takenAt: new Date().toISOString(),
        ...(label ? { purpose: 'label' as const } : {}),
      });
      void client.invalidateQueries({ queryKey: ['photos'] });
    } catch (error) {
      notifyError(error);
    }
  };
  const confirmDelete = (photo: Photo) => {
    if (!window.confirm('Smazat fotku?')) return;
    remove.mutate({ id: photo.id }, { onError: notifyError });
  };
  const setPurpose = (label: boolean) => (photo: Photo) =>
    purpose.mutate(
      { id: photo.id, purpose: label ? 'label' : null },
      {
        onSuccess: () => notifySaved(label ? 'Fotka je nálepka' : 'Fotka je mezi celkovými'),
        onError: notifyError,
      },
    );

  return (
    <Paper withBorder p="md">
      {editor.editor}
      <Stack gap="lg">
        <Title order={4}>Fotky kontroly a počty</Title>
        <PhotoStrip
          title="Celkové fotky kontroly"
          description="Do protokolu jako Fotodokumentace."
          photos={all.filter((p) => p.purpose !== 'label')}
          disabled={!editable}
          onAdd={() => void add(false)}
          onDelete={confirmDelete}
          photoAction={
            editable ? { label: 'Použít jako nálepku', onClick: setPurpose(true) } : undefined
          }
        />
        <PhotoStrip
          title="Fotka nálepky"
          description="Do protokolu na místo {{foto_nalepky}} v textu typu vybavení."
          photos={all.filter((p) => p.purpose === 'label')}
          disabled={!editable}
          onAdd={() => void add(true)}
          onDelete={confirmDelete}
          photoAction={
            editable ? { label: 'Přesunout mezi celkové', onClick: setPurpose(false) } : undefined
          }
        />
        <CheckedCounts
          types={countTypes}
          counts={inspection.checkedCounts}
          disabled={!editable}
          onSave={(equipmentTypeId, count) =>
            saveCount.mutate(
              { equipmentTypeId, count },
              { onSuccess: () => notifySaved('Počet uložen'), onError: notifyError },
            )
          }
        />
      </Stack>
    </Paper>
  );
}
