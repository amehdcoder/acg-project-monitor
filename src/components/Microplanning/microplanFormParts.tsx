// The small pieces the Geospatial Microplanning form and its settlement cards are both drawn from.
import { memo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Label } from "@/components/ui/label";
import { Check, ChevronsUpDown, Plus } from "lucide-react";

export const nativeSelectClass = "flex h-8 w-full rounded-md border border-input bg-background px-2 py-1 text-xs ring-offset-background focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50";

export const Field = memo(({ label, required, children, className }: { label: string; required?: boolean | undefined; children: React.ReactNode; className?: string | undefined }) => (
  <div className={`microplan-field space-y-1 ${className || ""}`}>
    <Label className="text-xs font-medium text-muted-foreground leading-snug">
      {label}{required && <span className="text-destructive ml-0.5">*</span>}
    </Label>
    {children}
  </div>
));
Field.displayName = "Field";

// Searchable combobox with inline "Add new" for FLHF/Settlement
export const SearchableFieldCombobox = memo(({ label, required, value, options, onSelect, onAddCustom, placeholder }: {
  label: string; required?: boolean | undefined; value: string; options: string[]; onSelect: (v: string) => void; onAddCustom: (name: string) => void; placeholder?: string | undefined;
}) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const filtered = options.filter(o => o.toLowerCase().includes(search.toLowerCase()));
  const showAdd = search.length > 1 && !filtered.some(o => o.toLowerCase() === search.toLowerCase());

  const highlightMatch = (text: string, query: string) => {
    if (!query) return <span>{text}</span>;
    const idx = text.toLowerCase().indexOf(query.toLowerCase());
    if (idx === -1) return <span>{text}</span>;
    return (
      <span>
        {text.slice(0, idx)}
        <span className="bg-primary/20 text-primary font-semibold rounded px-0.5">{text.slice(idx, idx + query.length)}</span>
        {text.slice(idx + query.length)}
      </span>
    );
  };

  return (
    <Field label={label} required={required}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button type="button" variant="outline" role="combobox" className={`h-8 w-full justify-between px-2 text-xs font-normal ${value ? "text-foreground" : "text-muted-foreground"}`}>
            <span className="truncate text-left">{value || placeholder || `Search ${label.toLowerCase()}...`}</span>
            <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[360px] max-w-[calc(100vw-2rem)] p-0 z-[10000]" align="start">
          <Command shouldFilter={false}>
            <CommandInput placeholder={`Type to search or add new...`} value={search} onValueChange={setSearch} className="text-sm" />
            <CommandList className="max-h-[280px]">
              {filtered.length === 0 && !showAdd && <CommandEmpty className="py-4 text-center text-xs text-muted-foreground">No results. Type a name to add it.</CommandEmpty>}
              {showAdd && (
                <CommandGroup heading="Add new entry">
                  <CommandItem onSelect={() => { onAddCustom(search); setOpen(false); setSearch(""); }} className="text-xs py-2 px-3 text-primary font-semibold">
                    <Plus className="mr-2 h-4 w-4" />
                    Add "{search}" (not in list)
                  </CommandItem>
                </CommandGroup>
              )}
              {filtered.length > 0 && (
                <CommandGroup heading={`${filtered.length} result${filtered.length !== 1 ? "s" : ""}`}>
                  {filtered.map(opt => (
                    <CommandItem
                      key={opt}
                      value={opt}
                      onSelect={() => { onSelect(opt); setOpen(false); setSearch(""); }}
                      className={`text-xs py-2 px-3 cursor-pointer ${value === opt ? "bg-primary/10 font-semibold" : "hover:bg-accent"}`}
                    >
                      <Check className={`mr-2 h-4 w-4 shrink-0 ${value === opt ? "opacity-100 text-primary" : "opacity-0"}`} />
                      <span className="truncate">{highlightMatch(opt, search)}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              )}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </Field>
  );
});
SearchableFieldCombobox.displayName = "SearchableFieldCombobox";

