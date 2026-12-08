import { ActionIcon, Group, Input, Paper, Text, TextInput, UnstyledButton } from '@mantine/core';
import type { DefectPart } from '@revize/shared';
import { IconX } from '@tabler/icons-react';

export interface DefectPartsInputProps {
  label: string;
  /** The bubbles written so far. */
  value: DefectPart[];
  onChange: (parts: DefectPart[]) => void;
  /** Text typed but not yet turned into a bubble (saved with the result too). */
  pending: string;
  onPendingChange: (text: string) => void;
  error?: string | null;
  disabled?: boolean;
  placeholder?: string;
}

/** The parts typed so far with the pending text as one more (less serious) part. */
export function withPending(parts: readonly DefectPart[], pending: string): DefectPart[] {
  const text = pending.trim();
  return text ? [...parts, { text, severe: false }] : [...parts];
}

/**
 * The defect description as bubbles: Enter (or a comma) closes one; tapping a bubble marks it
 * serious (the reason to take the item out of operation, red in the protocol) or less serious.
 */
export function DefectPartsInput({
  label,
  value,
  onChange,
  pending,
  onPendingChange,
  error,
  disabled,
  placeholder = 'Napište závadu a stiskněte Enter',
}: DefectPartsInputProps) {
  const add = () => {
    const text = pending.trim().replace(/,$/, '').trim();
    if (!text) return;
    onChange([...value, { text, severe: false }]);
    onPendingChange('');
  };
  return (
    <Input.Wrapper
      label={label}
      error={error}
      description="Klepnutím na bublinu ji označíte jako závažnou (důvod vyřazení, v protokolu červeně)."
    >
      <Paper withBorder p="xs" mt={4}>
        {value.length > 0 && (
          <Group gap={6} mb="xs" data-testid="defect-parts">
            {value.map((part, index) => (
              <Group
                key={`${part.text}-${index}`}
                gap={2}
                wrap="nowrap"
                style={{
                  borderRadius: 16,
                  padding: '4px 4px 4px 12px',
                  background: part.severe
                    ? 'var(--mantine-color-red-6)'
                    : 'var(--mantine-color-gray-1)',
                  border: '1px solid var(--mantine-color-gray-4)',
                }}
              >
                <UnstyledButton
                  disabled={disabled}
                  aria-pressed={part.severe}
                  aria-label={`${part.text}${part.severe ? ' (závažná)' : ''}`}
                  onClick={() =>
                    onChange(value.map((p, i) => (i === index ? { ...p, severe: !p.severe } : p)))
                  }
                >
                  <Text size="sm" fw={part.severe ? 700 : 400} c={part.severe ? 'white' : 'dark'}>
                    {part.text}
                  </Text>
                </UnstyledButton>
                <ActionIcon
                  size="sm"
                  variant="subtle"
                  color={part.severe ? 'white' : 'gray'}
                  disabled={disabled}
                  aria-label={`Odebrat ${part.text}`}
                  onClick={() => onChange(value.filter((_, i) => i !== index))}
                >
                  <IconX size={14} />
                </ActionIcon>
              </Group>
            ))}
          </Group>
        )}
        <TextInput
          aria-label={label}
          variant="unstyled"
          placeholder={placeholder}
          value={pending}
          disabled={disabled}
          data-autofocus
          onChange={(e) => {
            const text = e.currentTarget.value;
            // A comma closes the bubble too (as the text was written before).
            if (text.endsWith(',')) {
              const closed = text.slice(0, -1).trim();
              if (closed) {
                onChange([...value, { text: closed, severe: false }]);
                onPendingChange('');
                return;
              }
            }
            onPendingChange(text);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              add();
            } else if (e.key === 'Backspace' && !pending && value.length) {
              onChange(value.slice(0, -1));
            }
          }}
        />
      </Paper>
    </Input.Wrapper>
  );
}
