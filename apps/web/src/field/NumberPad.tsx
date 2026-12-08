import { Button, type ButtonProps, Group, Modal, SimpleGrid, Stack, Text } from '@mantine/core';
import { IconBackspace } from '@tabler/icons-react';
import { useEffect, useState, type ReactNode } from 'react';
import { usePress } from './press.js';

export interface NumberPadProps {
  opened: boolean;
  onClose: () => void;
  /**
   * Called with the typed digits after each key (`confirmed: false`) and on OK (`true`).
   * Returns true when the number was found and the pad can close (ADR-0012: after the 5th
   * digit an existing item opens by itself; 4-digit numbers are typed with a leading 0).
   */
  onNumber: (digits: string, confirmed: boolean) => boolean;
  /**
   * Letter parts of the designations in the inspection ("Ž", "NH", "ŽLS"): quick keys, so a
   * designation like "AG01" or "01-ŽLS" is typed without the keyboard (dashes do not matter).
   */
  tokens?: readonly string[];
}

/** A key that reacts to quick taps with a finger as well as the Apple Pencil (`usePress`). */
function PadKey({
  onPress,
  ...props
}: ButtonProps & { onPress: () => void; children: ReactNode; 'aria-label'?: string }) {
  return <Button {...props} {...usePress(onPress)} />;
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

export function NumberPad({ opened, onClose, onNumber, tokens = [] }: NumberPadProps) {
  const [digits, setDigits] = useState('');
  const [notFound, setNotFound] = useState(false);

  const close = () => {
    setDigits('');
    setNotFound(false);
    onClose();
  };
  const type = (key: string) => {
    if (digits.length >= 16) return;
    const next = digits + key;
    setDigits(next);
    setNotFound(false);
    // No lookup while typing (numbers have 4 to 6 digits): only OK (or Enter) looks up.
  };
  // A keyboard (or a keyboard-wedge scanner) types into the pad too; Enter looks up.
  useEffect(() => {
    if (!opened) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        confirm();
      } else if (/^\d$/.test(event.key)) {
        type(event.key);
      } else if (event.key === 'Backspace') {
        setDigits((d) => d.slice(0, -1));
        setNotFound(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  const confirm = () => {
    if (digits === '') return;
    if (onNumber(digits, true)) close();
    else setNotFound(true);
  };

  const big = { size: 'xl', h: 72, fz: 28 } as const;
  return (
    <Modal
      opened={opened}
      onClose={close}
      title={tokens.length ? 'Číslo TZ nebo označení' : 'Číslo TZ'}
      centered
      size="sm"
      zIndex={260}
    >
      <Stack>
        <Text
          ta="center"
          ff="monospace"
          fz={40}
          fw={700}
          mih={56}
          data-testid="number-display"
          c={notFound ? 'red' : undefined}
        >
          {digits || '–'}
        </Text>
        {notFound && (
          <Text ta="center" c="red" size="sm">
            Artikl {digits} v této kontrole není.
          </Text>
        )}
        {tokens.length > 0 && (
          <Group gap="xs" justify="center" data-testid="designation-keys">
            {tokens.map((token) => (
              <PadKey
                key={token}
                variant="light"
                size="lg"
                miw={64}
                aria-label={`Označení ${token}`}
                onPress={() => type(token)}
              >
                {token}
              </PadKey>
            ))}
          </Group>
        )}
        <SimpleGrid cols={3} spacing="xs">
          {KEYS.map((key) => (
            <PadKey key={key} variant="default" {...big} onPress={() => type(key)}>
              {key}
            </PadKey>
          ))}
          <PadKey
            variant="default"
            {...big}
            aria-label="Smazat číslici"
            onPress={() => {
              setDigits((current) => current.slice(0, -1));
              setNotFound(false);
            }}
          >
            <IconBackspace />
          </PadKey>
          <PadKey variant="default" {...big} onPress={() => type('0')}>
            0
          </PadKey>
          <PadKey {...big} onPress={confirm}>
            OK
          </PadKey>
        </SimpleGrid>
        <Text size="xs" c="dimmed" ta="center">
          Číslo TZ (4 až 6 číslic) potvrďte OK nebo Enterem.
          {tokens.length > 0 &&
            ' Označení zadejte v pořadí, jak je na štítku (AG + 01, nebo 01 + ŽLS) a potvrďte OK.'}
        </Text>
      </Stack>
    </Modal>
  );
}
