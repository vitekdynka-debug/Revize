import { NumberInput, SimpleGrid, Stack, Text } from '@mantine/core';
import { useState } from 'react';

export interface CheckedCountsProps {
  /** Equipment types of the inspection with the number of their items that have a result. */
  types: { id: string; name: string; checked: number }[];
  /** Entered counts (`{typeId: count}`); a type without one counts its results. */
  counts: Record<string, number>;
  disabled?: boolean;
  onSave: (equipmentTypeId: string, count: number | null) => void;
}

/**
 * "Zkontrolováno celkem" per equipment type: where only defective equipment is recorded, the
 * technician enters how many pieces were checked (printed in the protocol).
 */
export function CheckedCounts({ types, counts, disabled, onSave }: CheckedCountsProps) {
  if (!types.length) return null;
  return (
    <Stack gap={4}>
      <Text fw={600}>Zkontrolováno celkem</Text>
      <Text size="sm" c="dimmed">
        Kolik kusů jste zkontrolovali, i když nejsou v evidenci (např. vozíky bez závad). Prázdné =
        počet zkontrolovaných artiklů. Do protokolu jde jako {'{{pocet_zkontrolovanych}}'}.
      </Text>
      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm">
        {types.map((type) => (
          <CountField
            key={`${type.id}:${counts[type.id] ?? ''}`}
            type={type}
            value={counts[type.id] ?? null}
            disabled={disabled}
            onSave={(count) => onSave(type.id, count)}
          />
        ))}
      </SimpleGrid>
    </Stack>
  );
}

function CountField({
  type,
  value,
  disabled,
  onSave,
}: {
  type: { name: string; checked: number };
  value: number | null;
  disabled?: boolean;
  onSave: (count: number | null) => void;
}) {
  const [draft, setDraft] = useState<string | number>(value ?? '');
  const save = () => {
    const next = draft === '' ? null : Math.max(0, Math.round(Number(draft)));
    if (next !== value && (next === null || Number.isFinite(next))) onSave(next);
  };
  return (
    <NumberInput
      label={type.name}
      placeholder={`${type.checked} podle výsledků`}
      value={draft}
      onChange={setDraft}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
      }}
      min={0}
      allowDecimal={false}
      allowNegative={false}
      inputMode="numeric"
      suffix=" ks"
      disabled={disabled}
      size="md"
    />
  );
}
