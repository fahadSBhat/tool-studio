'use client';

import type { Field, FieldValue } from '@studio/daedalus';
import { Input } from '@studio/iris/components/input';
import { Label } from '@studio/iris/components/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@studio/iris/components/select';
import { Slider } from '@studio/iris/components/slider';
import { Switch } from '@studio/iris/components/switch';

const labelWithUnit = (field: Field) =>
  field.unit ? `${field.label} (${field.unit})` : field.label;

export const FieldControl = ({
  field,
  value,
  onChange,
}: {
  field: Field;
  value: FieldValue | undefined;
  onChange: (value: FieldValue) => void;
}) => {
  const id = `field-${field.key}`;

  if (field.type === 'toggle') {
    return (
      <div className="flex items-center justify-between gap-3">
        <Label htmlFor={id}>{field.label}</Label>
        <Switch id={id} checked={value === true} onCheckedChange={onChange} />
      </div>
    );
  }

  if (field.type === 'select') {
    return (
      <div className="space-y-1.5">
        <Label htmlFor={id}>{labelWithUnit(field)}</Label>
        <Select value={String(value)} onValueChange={(next) => onChange(Number(next))}>
          <SelectTrigger id={id} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {field.options.map((option) => (
              <SelectItem key={option.value} value={String(option.value)}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    );
  }

  if (field.type === 'range') {
    const number = Number(value);
    return (
      <div className="space-y-2.5">
        <div className="flex items-baseline justify-between gap-3">
          <Label htmlFor={id}>{labelWithUnit(field)}</Label>
          <span className="text-sm tabular-nums">{number}</span>
        </div>
        <Slider
          id={id}
          aria-label={field.label}
          min={field.min}
          max={field.max}
          step={field.step ?? 1}
          value={[number]}
          onValueChange={([next]) => next !== undefined && onChange(next)}
        />
      </div>
    );
  }

  if (field.type === 'text') {
    return (
      <div className="space-y-1.5">
        <Label htmlFor={id}>{labelWithUnit(field)}</Label>
        <Input
          id={id}
          maxLength={field.maxLength ?? 200}
          value={String(value ?? '')}
          onChange={(event) => onChange(event.target.value)}
        />
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{labelWithUnit(field)}</Label>
      <Input
        id={id}
        type="number"
        min={field.min}
        max={field.max}
        step={field.step ?? 'any'}
        value={String(value ?? '')}
        onChange={(event) => {
          const next = event.target.valueAsNumber;
          if (Number.isFinite(next)) onChange(next);
        }}
      />
    </div>
  );
};
