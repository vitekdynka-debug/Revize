import { ActionIcon, Group, Image, Loader, Paper, Portal, Text } from '@mantine/core';
import type { Photo } from '@revize/shared';
import { IconX } from '@tabler/icons-react';
import { usePhotoUrl } from '../api/hooks.js';

/**
 * A photo shown on the free part of the screen next to a drawer on the right (`drawerWidth`),
 * not over it: the form in the drawer stays usable while the details are copied from the photo.
 */
export function PhotoBeside({
  photo,
  drawerWidth,
  onClose,
}: {
  photo: Photo | null;
  drawerWidth: string;
  onClose: () => void;
}) {
  const src = usePhotoUrl(photo?.id ?? '', 'original');
  if (!photo) return null;
  return (
    <Portal>
      <Paper
        shadow="xl"
        p="sm"
        data-testid="photo-beside"
        style={{
          position: 'fixed',
          top: 0,
          bottom: 0,
          left: 0,
          right: drawerWidth,
          // Above the drawer's overlay, beside the drawer itself.
          zIndex: 450,
          display: 'flex',
          flexDirection: 'column',
          borderRadius: 0,
        }}
      >
        <Group justify="space-between" mb="xs">
          <Text fw={600}>Fotka vedle formuláře</Text>
          <ActionIcon variant="subtle" size="lg" aria-label="Zavřít fotku" onClick={onClose}>
            <IconX />
          </ActionIcon>
        </Group>
        <div style={{ flex: 1, minHeight: 0, display: 'flex', alignItems: 'center' }}>
          {src ? (
            <Image src={src} alt="Fotka" fit="contain" h="100%" w="100%" />
          ) : (
            <Loader m="xl" />
          )}
        </div>
      </Paper>
    </Portal>
  );
}
