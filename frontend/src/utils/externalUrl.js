// Validasi URL eksternal untuk tautan yang dibuka di tab baru.
// Hanya http/https yang diterima; javascript:, data:, dan skema lain ditolak
// agar tautan yang dikirim admin tidak bisa menjalankan skrip di browser.
export function isValidExternalUrl(value) {
  if (!value) return false;
  try {
    const parsed = new URL(value);
    return ['http:', 'https:'].includes(parsed.protocol) && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

export function safeExternalHref(value) {
  return isValidExternalUrl(value) ? value : undefined;
}
