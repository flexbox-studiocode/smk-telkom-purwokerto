// Format waktu riwayat login. Sumber kebenaran waktu adalah backend (UTC);
// browser hanya menampilkan. Semua tampilan memakai Asia/Jakarta sampai detik.
const WIB_TIME_ZONE = 'Asia/Jakarta';
const WIB_LABEL = 'WIB';

const dateTimeFormatter = new Intl.DateTimeFormat('id-ID', {
  timeZone: WIB_TIME_ZONE,
  day: '2-digit',
  month: 'long',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

// `01 Desember 2026, 16:30:45 WIB`. Format dijaga identik untuk list dan detail.
export function formatJakartaDateTime(value, fallback = '—') {
  if (!value) return fallback;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return fallback;
  const parts = Object.fromEntries(
    dateTimeFormatter
      .formatToParts(date)
      .filter((part) => part.type !== 'literal')
      .map((part) => [part.type, part.value]),
  );
  return `${parts.day} ${parts.month} ${parts.year}, ${parts.hour}:${parts.minute}:${parts.second} ${WIB_LABEL}`;
}

export const DEVICE_TYPE_LABEL = {
  desktop: 'Desktop',
  mobile: 'Mobile',
  tablet: 'Tablet',
  unknown: 'Tidak diketahui',
};

export const LOGIN_STATUS = {
  active: { label: 'Aktif', className: 'bg-green-50 text-green-700 border-green-200' },
  logged_out: { label: 'Logout', className: 'bg-dark-100 text-dark-600 border-dark-200' },
  expired: { label: 'Kedaluwarsa', className: 'bg-amber-50 text-amber-700 border-amber-200' },
  revoked: { label: 'Dicabut', className: 'bg-red-50 text-red-700 border-red-200' },
};

export const END_REASON_LABEL = {
  logout: 'Logout mandiri',
  expired: 'Sesi kedaluwarsa',
  revoked: 'Dicabut admin',
  password_reset: 'Reset sandi',
};

export function statusMeta(status) {
  return LOGIN_STATUS[status] ?? { label: status || 'Tidak diketahui', className: 'bg-dark-100 text-dark-600 border-dark-200' };
}

// Ringkasan perangkat untuk list: "Windows 11 · Chrome · Desktop".
export function deviceSummary(row) {
  const os = [row?.operatingSystem, row?.osVersion].filter(Boolean).join(' ');
  return [os || 'Sistem tidak dikenal', row?.browser || 'Browser tidak dikenal', DEVICE_TYPE_LABEL[row?.deviceType] ?? DEVICE_TYPE_LABEL.unknown].join(' · ');
}

export function browserLabel(row) {
  if (!row?.browser) return '—';
  return row.browserVersion ? `${row.browser} ${row.browserVersion}` : row.browser;
}

export function osLabel(row) {
  if (!row?.operatingSystem) return '—';
  return row.osVersion ? `${row.operatingSystem} ${row.osVersion}` : row.operatingSystem;
}

// IP loopback ditampilkan jelas; nilai lain apa adanya. Backend sudah
// menormalkan IPv4-mapped IPv6, jadi tidak ada lagi "::ffff:127.0.0.1".
export function formatIpAddress(ip) {
  if (!ip) return 'Tidak diketahui';
  if (ip === '127.0.0.1' || ip === '::1') return 'Localhost (127.0.0.1)';
  return ip;
}