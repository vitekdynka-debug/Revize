import { Image, Loader, Stack, Text } from '@mantine/core';
import type { Photo } from '@revize/shared';
import { usePhotoUrl, usePhotos } from '../api/hooks.js';

function LargePhoto({ photo }: { photo: Photo }) {
  const url = usePhotoUrl(photo.id, 'original');
  if (!url) return <Loader size="sm" />;
  return (
    <a href={url} target="_blank" rel="noreferrer" title="Otevřít v plné velikosti">
      <Image src={url} alt="Fotka artiklu" radius="sm" fit="contain" mah="60vh" />
    </a>
  );
}

/**
 * The item's own photos (nameplate, overview) shown large next to its form: details of a
 * preliminary item are copied from them in the office.
 */
export function ItemPhotosPanel({ itemId }: { itemId: string }) {
  const photos = usePhotos({ itemId });
  const own = (photos.data ?? []).filter((p) => p.owner === 'item');
  if (photos.isPending) return <Loader size="sm" />;
  if (!own.length) {
    return (
      <Text size="sm" c="dimmed">
        Artikl nemá fotky (štítek, celkový pohled).
      </Text>
    );
  }
  return (
    <Stack gap="sm" style={{ position: 'sticky', top: 0 }}>
      <Text fw={600}>Fotky artiklu</Text>
      {own.map((photo) => (
        <LargePhoto key={photo.id} photo={photo} />
      ))}
    </Stack>
  );
}
