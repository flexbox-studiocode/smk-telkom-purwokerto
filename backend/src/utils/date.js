// Util tanggal untuk zona bisnis sekolah (Asia/Jakarta).
// MySQL menyimpan kolom DATE; agar tanggal bisnis tidak bergeser karena
// timezone server, semua perhitungan "hari ini" memakai zona Asia/Jakarta dan
// direpresentasikan sebagai tengah malam UTC (YYYY-MM-DDT00:00:00.000Z).

export const TIMEZONE = 'Asia/Jakarta';

export function jakartaDateString(value = new Date()) {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) throw new Error(`Tanggal tidak valid: ${value}`);
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit' })
      .formatToParts(d)
      .filter((p) => p.type !== 'literal')
      .map((p) => [p.type, p.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}

// Mengembalikan Date pada tengah malam UTC untuk tanggal bisnis Asia/Jakarta.
export function jakartaToday(now = new Date()) {
  return new Date(`${jakartaDateString(now)}T00:00:00.000Z`);
}

// Timestamp ringkas untuk nama file: YYYYMMDD-HHmmss pada zona Asia/Jakarta.
export function jakartaCompactTimestamp(value = new Date()) {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) throw new Error(`Tanggal tidak valid: ${value}`);
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
    })
      .formatToParts(d)
      .filter((p) => p.type !== 'literal')
      .map((p) => [p.type, p.value]),
  );
  // Intl dapat mengembalikan jam "24" untuk tengah malam pada sebagian runtime.
  const hour = parts.hour === '24' ? '00' : parts.hour;
  return `${parts.year}${parts.month}${parts.day}-${hour}${parts.minute}${parts.second}`;
}

// Tanggal-waktu "YYYY-MM-DD HH:mm:ss" pada zona Asia/Jakarta. Dipakai untuk
// wp:post_date WXR yang memang harus waktu lokal situs, bukan UTC.
export function jakartaDateTimeString(value) {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
    })
      .formatToParts(d)
      .filter((p) => p.type !== 'literal')
      .map((p) => [p.type, p.value]),
  );
  const hour = parts.hour === '24' ? '00' : parts.hour;
  return `${parts.year}-${parts.month}-${parts.day} ${hour}:${parts.minute}:${parts.second}`;
}

// Tanggal-waktu UTC "YYYY-MM-DD HH:mm:ss" untuk SQL (kolom DATETIME) dan
// wp:post_date_gmt.
export function utcDateTimeString(value) {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.toISOString().slice(0, 19).replace('T', ' ')}`;
}
