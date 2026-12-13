'use client';

import { useDebouncedValue } from '@studio/hephaestus/hooks';
import { Badge } from '@studio/iris/components/badge';
import { Button } from '@studio/iris/components/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@studio/iris/components/command';
import { Popover, PopoverContent, PopoverTrigger } from '@studio/iris/components/popover';
import { cn } from '@studio/iris/lib/utils';
import { Check, ChevronsUpDown, X } from 'lucide-react';
import * as React from 'react';

type SearchableSelectOption = { value: string; label: string };

type SearchableSelectProps = {
  options: readonly (string | SearchableSelectOption)[];
  value: readonly string[];
  onValueChange: (value: string[]) => void;
  multiple?: boolean;
  onSearchChange?: (search: string) => void;
  debounceMs?: number;
  isLoading?: boolean;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  className?: string;
  id?: string;
};

const toOption = (option: string | SearchableSelectOption): SearchableSelectOption =>
  typeof option === 'string' ? { value: option, label: option } : option;

function SearchableSelect({
  options,
  value,
  onValueChange,
  multiple = false,
  onSearchChange,
  debounceMs = 300,
  isLoading = false,
  placeholder = 'Select',
  searchPlaceholder = 'Search',
  emptyText = 'No results',
  disabled,
  className,
  id,
}: SearchableSelectProps) {
  const [open, setOpen] = React.useState(false);
  const [search, setSearch] = React.useState('');
  const debouncedSearch = useDebouncedValue(search, debounceMs);
  const serverSearch = onSearchChange !== undefined;

  React.useEffect(() => {
    onSearchChange?.(debouncedSearch.trim());
  }, [debouncedSearch, onSearchChange]);

  const items = options.map(toOption);
  const labelFor = (selected: string) =>
    items.find((item) => item.value === selected)?.label ?? selected;

  const toggle = (selected: string) => {
    if (!multiple) {
      onValueChange([selected]);
      setOpen(false);
      return;
    }
    onValueChange(
      value.includes(selected) ? value.filter((item) => item !== selected) : [...value, selected],
    );
  };

  const remove = (selected: string) => onValueChange(value.filter((item) => item !== selected));

  const triggerLabel = !multiple && value[0] ? labelFor(value[0]) : placeholder;

  return (
    <div className={cn('grid gap-2', className)}>
      <Popover
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) {
            setSearch('');
          }
        }}
      >
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            disabled={disabled}
            className="w-full justify-between font-normal"
          >
            <span className={cn('truncate', value.length === 0 && 'text-muted-foreground')}>
              {triggerLabel}
            </span>
            <ChevronsUpDown className="text-muted-foreground" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-(--radix-popover-trigger-width) p-0" align="start">
          <Command shouldFilter={!serverSearch}>
            <CommandInput
              placeholder={searchPlaceholder}
              value={search}
              onValueChange={setSearch}
            />
            <CommandList>
              {isLoading ? (
                <div className="text-muted-foreground py-6 text-center text-sm">Searching</div>
              ) : (
                <CommandEmpty>{emptyText}</CommandEmpty>
              )}
              <CommandGroup>
                {items.map((item) => (
                  <CommandItem
                    key={item.value}
                    value={item.label}
                    onSelect={() => toggle(item.value)}
                  >
                    <Check className={value.includes(item.value) ? 'opacity-100' : 'opacity-0'} />
                    {item.label}
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {multiple && value.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {value.map((selected) => (
            <Badge key={selected} variant="secondary" className="gap-1">
              {labelFor(selected)}
              <button
                type="button"
                aria-label={`Remove ${labelFor(selected)}`}
                disabled={disabled}
                onClick={() => remove(selected)}
              >
                <X className="size-3" />
              </button>
            </Badge>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export { SearchableSelect };
export type { SearchableSelectOption, SearchableSelectProps };
