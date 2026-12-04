import React, { useEffect, useRef, useState } from 'react';
import { MapPin } from 'lucide-react';

interface StationOption {
  station_code: string;
  station_name: string;
  state: string | null;
  railway_zone_code: string | null;
  scheduled_train_count?: number;
}

interface StationAutocompleteInputProps {
  label: string;
  value: string;
  onChange: (code: string) => void;
  placeholder?: string;
  id?: string;
}

export const StationAutocompleteInput: React.FC<StationAutocompleteInputProps> = ({
  label,
  value,
  onChange,
  placeholder = 'City, station name, or code (e.g. Mumbai, NDLS)',
  id
}) => {
  const [inputText, setInputText] = useState(value);
  const [options, setOptions] = useState<StationOption[]>([]);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const ignoreNextFetchRef = useRef(false);

  useEffect(() => {
    setInputText(value);
  }, [value]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    if (ignoreNextFetchRef.current) {
      ignoreNextFetchRef.current = false;
      return;
    }
    const q = inputText.trim();
    if (q.length < 2) {
      setOptions([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/stations?q=${encodeURIComponent(q)}&limit=7&sortBy=trains_desc`);
        if (!res.ok) return;
        const json = await res.json();
        if (!cancelled) {
          setOptions(json.items || []);
          setActiveIndex(-1);
        }
      } catch {
        // Ignore transient lookup failures
      }
    }, 150);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [inputText]);

  const selectOption = (opt: StationOption) => {
    ignoreNextFetchRef.current = true;
    setInputText(opt.station_code);
    onChange(opt.station_code);
    setOpen(false);
    setOptions([]);
  };

  return (
    <div ref={containerRef} className="relative">
      <label htmlFor={id} className="block text-xs font-medium text-slate-600 mb-1.5">
        {label}
      </label>
      <div className="relative">
        <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          id={id}
          type="text"
          value={inputText}
          autoComplete="off"
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            const val = e.target.value;
            setInputText(val);
            onChange(val.trim().toUpperCase());
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (!open || options.length === 0) return;
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActiveIndex((prev) => (prev + 1) % options.length);
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActiveIndex((prev) => (prev <= 0 ? options.length - 1 : prev - 1));
            } else if (e.key === 'Enter' && activeIndex >= 0) {
              e.preventDefault();
              selectOption(options[activeIndex]);
            } else if (e.key === 'Escape') {
              setOpen(false);
            }
          }}
          placeholder={placeholder}
          className="w-full pl-9 pr-3 py-2 text-sm text-slate-900 bg-white border border-slate-200 rounded-md focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
        />
      </div>

      {open && options.length > 0 && (
        <div
          role="listbox"
          className="absolute z-40 mt-1 w-full bg-white border border-slate-200 rounded-md shadow-lg overflow-hidden"
        >
          {options.map((opt, idx) => (
            <button
              key={opt.station_code}
              type="button"
              role="option"
              aria-selected={idx === activeIndex}
              onMouseDown={(e) => {
                e.preventDefault();
                selectOption(opt);
              }}
              className={`w-full text-left px-3 py-2 flex items-center justify-between gap-2 text-xs transition-colors ${
                idx === activeIndex ? 'bg-blue-50 text-blue-900' : 'hover:bg-slate-50 text-slate-800'
              }`}
            >
              <div className="min-w-0">
                <span className="font-mono font-semibold text-blue-700 mr-2">{opt.station_code}</span>
                <span className="font-medium truncate">{opt.station_name}</span>
              </div>
              <span className="text-[11px] text-slate-500 shrink-0 font-mono">
                {opt.railway_zone_code || opt.state || ''}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
