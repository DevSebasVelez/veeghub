"use client";

import { useState } from "react";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { CalendarIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";

// Calendar-date semantics: state is a plain "YYYY-MM-DD" string so the value
// never crosses a timezone boundary. Conversion to a Date only happens at the
// Calendar component boundary (local-noon construction avoids DST edge cases).

const YEARS_BACK = 10;
const YEARS_AHEAD = 10;

function toIsoDate(value: Date | string | null | undefined): string {
  if (!value) return "";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

function fromIsoDate(iso: string): Date | undefined {
  if (!iso) return undefined;
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
}

export function DatePickerField({
  name,
  defaultValue,
  value,
  onChange,
  placeholder = "Seleccionar fecha",
  className,
  ariaLabel,
}: {
  /** Form field name; leave out when used controlled. */
  name?: string;
  defaultValue?: Date | string | null;
  /** Controlled "YYYY-MM-DD" ("" = none), for forms kept in state. */
  value?: string;
  onChange?: (iso: string) => void;
  placeholder?: string;
  className?: string;
  ariaLabel?: string;
}) {
  const [ownIso, setOwnIso] = useState<string>(() => toIsoDate(defaultValue));
  const iso = value ?? ownIso;
  const setIso = (next: string) => (value !== undefined ? onChange?.(next) : setOwnIso(next));
  const selected = fromIsoDate(iso);
  const [open, setOpen] = useState(false);

  // Year dropdown range. react-day-picker defaults to 100 years back through
  // the end of the current year, which blocks future dates (planned
  // milestones, end dates). Use a business-sized window instead, widened to
  // include the selected date if it falls outside.
  const thisYear = new Date().getFullYear();
  const startYear = Math.min(thisYear - YEARS_BACK, selected?.getFullYear() ?? thisYear);
  const endYear = Math.max(thisYear + YEARS_AHEAD, selected?.getFullYear() ?? thisYear);
  const startMonth = new Date(startYear, 0, 1);
  const endMonth = new Date(endYear, 11, 31);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      {name ? <input type="hidden" name={name} value={iso} /> : null}
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          aria-label={ariaLabel}
          className={cn(
            "h-10 w-full justify-start text-left font-normal",
            !selected && "text-muted-foreground",
            className,
          )}
        >
          <CalendarIcon />
          {selected
            ? format(selected, value !== undefined ? "d MMM yyyy" : "PPP", { locale: es })
            : placeholder}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          selected={selected}
          onSelect={(d) => {
            if (!d) {
              setIso("");
              return;
            }
            setIso(
              `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`,
            );
            setOpen(false);
          }}
          defaultMonth={selected}
          locale={es}
          captionLayout="dropdown"
          startMonth={startMonth}
          endMonth={endMonth}
        />
      </PopoverContent>
    </Popover>
  );
}
