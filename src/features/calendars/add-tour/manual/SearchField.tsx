import React, { useEffect, useMemo, useRef, useState } from "react";
import { Plus, Search } from "lucide-react";
import type { RefItem } from "../../services/quickCreate.types";
import { norm } from "./helpers";

export default function SearchField({
  label,
  icon,
  value,
  placeholder,
  onChange,
  suggestions,
  onSelect,
  onCreate,
}: {
  label: string;
  icon: React.ReactNode;
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
  suggestions: RefItem[];
  onSelect: (item: RefItem) => void;
  onCreate: () => void;
}) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  const filtered = useMemo(() => {
    const q = norm(value);

    if (!q) return suggestions;

    return suggestions.filter((item) => norm(item.name).includes(q));
  }, [suggestions, value]);

  useEffect(() => {
    function handleOutside(event: MouseEvent) {
      if (
        wrapperRef.current &&
        !wrapperRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", handleOutside);

    return () => {
      document.removeEventListener("mousedown", handleOutside);
    };
  }, []);

  return (
    <div ref={wrapperRef} className="relative">
      <label className="mb-1.5 flex items-center gap-2 text-xs font-bold text-base-content/60">
        {icon}
        {label}
      </label>

      <div className="relative">
        <input
          type="text"
          value={value}
          placeholder={placeholder}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
          }}
          className="input input-bordered w-full min-h-12 rounded-xl pr-10 bg-base-100"
        />

        <Search
          size={17}
          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 opacity-35"
        />
      </div>

      {open && (
        <div className="absolute z-50 mt-1 w-full overflow-hidden rounded-xl border border-base-content/10 bg-base-100 shadow-xl">
          {filtered.length > 0 ? (
            <div className="max-h-56 overflow-y-auto">
              {filtered.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelect(item);
                    setOpen(false);
                  }}
                  className="flex min-h-11 w-full items-center px-4 text-left text-sm hover:bg-base-content/5"
                >
                  {item.name}
                </button>
              ))}
            </div>
          ) : null}

          {value.trim() && (
            <button
              type="button"
              onClick={() => {
                onCreate();
                setOpen(false);
              }}
              className="flex min-h-11 w-full items-center gap-2 border-t border-base-content/10 px-4 text-left text-sm font-semibold text-primary hover:bg-primary/5"
            >
              <Plus size={16} />
              Crear «{value.trim()}»
            </button>
          )}
        </div>
      )}
    </div>
  );
}
