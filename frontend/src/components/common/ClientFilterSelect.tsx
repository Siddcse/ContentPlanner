'use client';

import { useMemo, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { cn } from '@/utils/cn';

export interface ClientFilterOption {
  _id: string;
  name?: string;
  companyName?: string;
}

interface ClientFilterSelectProps {
  clients: ClientFilterOption[];
  value: string;
  onValueChange: (value: string) => void;
  allLabel?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  className?: string;
}

export function ClientFilterSelect({
  clients,
  value,
  onValueChange,
  allLabel = 'All Clients',
  searchPlaceholder = 'Search client...',
  emptyText = 'No client found.',
  className,
}: ClientFilterSelectProps) {
  const [open, setOpen] = useState(false);

  const selectedLabel = useMemo(() => {
    if (!value || value === 'all') return allLabel;
    const match = clients.find((c) => c._id === value);
    return match ? match.companyName || match.name || allLabel : allLabel;
  }, [value, clients, allLabel]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        type="button"
        role="combobox"
        aria-expanded={open}
        className={cn(
          'inline-flex h-9 w-full items-center justify-between gap-2 rounded-lg border border-[#e1e6dc] bg-[#fefffb] px-3 text-sm text-slate-700 shadow-2xs transition-colors hover:bg-[#f7f9f3] focus:outline-none focus:ring-2 focus:ring-blue-500/20 sm:w-[190px]',
          className
        )}
      >
        <span className="truncate">{selectedLabel}</span>
        <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[240px] p-0">
        <Command>
          <CommandInput placeholder={searchPlaceholder} />
          <CommandList>
            <CommandEmpty>{emptyText}</CommandEmpty>
            <CommandGroup>
              <CommandItem
                value={`all ${allLabel}`}
                onSelect={() => {
                  onValueChange('all');
                  setOpen(false);
                }}
              >
                <Check
                  className={cn(
                    'mr-2 h-4 w-4 shrink-0',
                    value === 'all' ? 'opacity-100 text-[#244530]' : 'opacity-0'
                  )}
                />
                <span className="truncate">{allLabel}</span>
              </CommandItem>
              {clients.map((client) => {
                const label = client.companyName || client.name || 'Unnamed';
                return (
                  <CommandItem
                    key={client._id}
                    value={`${label} ${client.name ?? ''} ${client._id}`}
                    onSelect={() => {
                      onValueChange(client._id);
                      setOpen(false);
                    }}
                  >
                    <Check
                      className={cn(
                        'mr-2 h-4 w-4 shrink-0',
                        value === client._id
                          ? 'opacity-100 text-[#244530]'
                          : 'opacity-0'
                      )}
                    />
                    <span className="truncate">{label}</span>
                  </CommandItem>
                );
              })}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
