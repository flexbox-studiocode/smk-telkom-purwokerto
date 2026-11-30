import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';

// Combobox model yang dapat dicari, menggantikan <datalist> bawaan browser.
//
// Alasan: <datalist> tidak menampilkan status (mis. model yang tidak dapat
// diakses), tidak bisa diberi gaya, dan perilaku papan tombolnya berbeda-beda
// antar browser. Nilai yang diketik SELALU boleh berupa model ID asli, jadi
// admin tetap dapat mengetik manual saat discovery tidak tersedia.
//
// Papan tombol: Arrow untuk memindah sorotan, Enter memilih, Escape menutup,
// klik di luar menutup. Sorotan memakai `aria-activedescendant`.
const AiModelCombobox = ({
  id,
  value,
  onChange,
  options = [],
  placeholder = 'Model ID, mis. gemini-2.5-flash',
  disabled = false,
  describedBy,
  invalid = false,
  required = false,
}) => {
  const uid = useId();
  const listId = `${uid}-listbox`;
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(-1);
  const rootRef = useRef(null);
  const inputRef = useRef(null);

  const daftar = useMemo(() => (Array.isArray(options) ? options : []), [options]);
  const cari = value.trim().toLowerCase();
  const cocok = useMemo(() => {
    if (!cari) return daftar;
    return daftar.filter((item) => item.id.toLowerCase().includes(cari) || String(item.label || '').toLowerCase().includes(cari));
  }, [daftar, cari]);

  // Pilihan dianggap "tidak tersedia" bila discovery berjalan dan model tidak
  // ada di daftar. Nilai TIDAK dihapus otomatis; admin yang memutuskan.
  const dipilihAdaDiDaftar = useMemo(
    () => daftar.some((item) => item.id === value.trim()),
    [daftar, value],
  );

  useEffect(() => {
    if (!open) return undefined;
    const tutup = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target)) setOpen(false);
    };
    document.addEventListener('mousedown', tutup);
    return () => document.removeEventListener('mousedown', tutup);
  }, [open]);

  const buka = () => { if (!disabled) setOpen(true); };

  const pilih = (item) => {
    onChange(item.id);
    setOpen(false);
    setHighlight(-1);
    inputRef.current?.focus();
  };

  const onKeyDown = (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!open) { buka(); setHighlight(cocok.length ? 0 : -1); return; }
      setHighlight((current) => (cocok.length ? (current + 1) % cocok.length : -1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) { buka(); setHighlight(cocok.length ? cocok.length - 1 : -1); return; }
      setHighlight((current) => (cocok.length ? (current - 1 + cocok.length) % cocok.length : -1));
    } else if (event.key === 'Enter') {
      // Enter memilih sorotan saat daftar terbuka; bila tidak ada sorotan,
      // biarkan submit form berjalan seperti biasa.
      if (open && highlight >= 0 && cocok[highlight]) { event.preventDefault(); pilih(cocok[highlight]); }
      else if (open) setOpen(false);
    } else if (event.key === 'Escape') {
      if (open) { event.preventDefault(); setOpen(false); }
    } else if (event.key === 'Tab') {
      setOpen(false);
    }
  };

  const aktion = open && highlight >= 0 && cocok[highlight] ? `${listId}-${highlight}` : undefined;
  const peringatan = daftar.length > 0 && value.trim() && !dipilihAdaDiDaftar;

  return (
    <div ref={rootRef} className="relative">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-dark-400" aria-hidden="true" />
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={aktion}
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
          autoComplete="off"
          spellCheck={false}
          required={required}
          disabled={disabled}
          value={value}
          placeholder={placeholder}
          onChange={(event) => { onChange(event.target.value); buka(); setHighlight(0); }}
          onFocus={buka}
          onKeyDown={onKeyDown}
          className={`w-full rounded-lg border bg-white py-2.5 pl-9 pr-9 text-sm text-dark-900 outline-none transition-colors placeholder:text-dark-400 focus:border-primary disabled:cursor-not-allowed disabled:bg-dark-50 ${invalid || peringatan ? 'border-amber-400' : 'border-dark-200'}`}
        />
        <button
          type="button"
          tabIndex={-1}
          disabled={disabled}
          onClick={() => (open ? setOpen(false) : (buka(), inputRef.current?.focus()))}
          aria-label={open ? 'Tutup daftar model' : 'Buka daftar model'}
          className="absolute inset-y-0 right-0 flex w-9 items-center justify-center text-dark-500 hover:text-primary disabled:opacity-40"
        >
          <ChevronDown className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
      </div>

      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Daftar model"
          className="absolute z-30 mt-1.5 max-h-64 w-full overflow-y-auto rounded-xl border border-dark-200 bg-white py-1 shadow-card"
        >
          {cocok.length === 0 ? (
            <li role="presentation" className="px-3 py-2.5 text-xs text-dark-500">
              {daftar.length === 0 ? 'Belum ada daftar model. Ketik model ID manual atau muat daftar model.' : `Tidak ada model yang cocok dengan "${value.trim()}".`}
            </li>
          ) : (
            cocok.map((item, index) => {
              const dipilih = item.id === value.trim();
              return (
                <li
                  key={item.id}
                  id={`${listId}-${index}`}
                  role="option"
                  aria-selected={dipilih}
                  onMouseEnter={() => setHighlight(index)}
                  onMouseDown={(event) => { event.preventDefault(); pilih(item); }}
                  className={`flex cursor-pointer items-center justify-between gap-3 px-3 py-2 text-sm ${index === highlight ? 'bg-primary-50 text-primary' : 'text-dark-700'}`}
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{item.id}</span>
                    {item.label && item.label !== item.id && <span className="block truncate text-xs text-dark-500">{item.label}</span>}
                  </span>
                  {dipilih && <Check className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />}
                </li>
              );
            })
          )}
        </ul>
      )}
      {peringatan && (
        <p className="mt-1.5 text-xs text-amber-700">
          Model &quot;{value.trim()}&quot; tidak ada di daftar discovery provider. Nilai tetap disimpan; pastikan ID-nya benar.
        </p>
      )}
    </div>
  );
};

export default AiModelCombobox;