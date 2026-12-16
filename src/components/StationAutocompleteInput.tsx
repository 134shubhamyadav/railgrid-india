import React, { useEffect, useId, useRef, useState } from 'react';
import { MapPin } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { RG_EASE_SETTLE, RG_EASE_SHEET } from './MotionPrimitives';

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
  const reactId = useId();
  const inputId = id || `station-autocomplete-${reactId}`;
  const listboxId = `${inputId}-listbox`;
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
    setActiveIndex(-1);
  };

  const isExpanded = open && options.length > 0;
  const activeOptionId =
    isExpanded && activeIndex >= 0 && options[activeIndex]
      ? `${listboxId}-opt-${options[activeIndex].station_code}`
      : undefined;

  return (
    <div ref={containerRef} className="relative">
      <label htmlFor={inputId} className="block text-xs font-medium text-[#f5f3ef]/62 mb-1.5">
        {label}
      </label>
      <div className="relative">
        <MapPin className="w-4 h-4 text-[#e3c28d]/75 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          id={inputId}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={isExpanded}
          aria-controls={listboxId}
          aria-activedescendant={activeOptionId}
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
              setActiveIndex(-1);
            }
          }}
          placeholder={placeholder}
          className="hg-input w-full pl-9 pr-3 h-10 text-sm rounded-xl"
        />
      </div>

      <AnimatePresence>
        {isExpanded && (
          <motion.div
            id={listboxId}
            role="listbox"
            initial={{ opacity: 0, y: -5, scale: 0.985 }}
            animate={{
              opacity: 1,
              y: 0,
              scale: 1,
              transition: { duration: 0.16, ease: RG_EASE_SETTLE }
            }}
            exit={{
              opacity: 0,
              y: -3,
              scale: 0.985,
              transition: { duration: 0.11, ease: RG_EASE_SHEET }
            }}
            className="absolute z-50 mt-1.5 w-full bg-[#131419]/98 border border-white/14 rounded-xl shadow-[0_24px_50px_-14px_rgba(0,0,0,0.92)] backdrop-blur-xl overflow-hidden origin-top"
          >
            {options.map((opt, idx) => (
              <button
                key={opt.station_code}
                id={`${listboxId}-opt-${opt.station_code}`}
                type="button"
                role="option"
                aria-selected={idx === activeIndex}
                onMouseEnter={() => setActiveIndex(idx)}
                onMouseDown={(e) => {
                  e.preventDefault();
                  selectOption(opt);
                }}
                className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs transition-colors duration-100 border-b border-white/[0.05] last:border-b-0 ${
                  idx === activeIndex
                    ? 'bg-[#e3c28d]/15 text-[#f5f3ef]'
                    : 'hover:bg-white/[0.06] text-[#f5f3ef]/85'
                }`}
              >
                <div className="min-w-0">
                  <span className="font-mono font-semibold text-[#e3c28d] mr-2">{opt.station_code}</span>
                  <span className="font-medium truncate">{opt.station_name}</span>
                </div>
                <span className="text-[11px] text-[#f5f3ef]/45 shrink-0 font-mono">
                  {opt.railway_zone_code || opt.state || ''}
                </span>
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
