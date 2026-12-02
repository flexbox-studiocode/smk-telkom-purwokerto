// Layanan frontend untuk export konten CMS.
//
// - getContentExportCounts: jumlah record per kategori (dari backend, sesuai
//   filter status/rentang tanggal).
// - downloadContentExport: meminta berkas export dan mengembalikan Blob beserta
//   nama file dari header Content-Disposition. Backend membalas biner, jadi
//   request memakai raw Response dan bukan parser JSON apiRequest.
import { apiRequest, ApiError } from './apiClient';

function parseFilename(disposition) {
  if (!disposition) return null;
  const match = /filename\*?=(?:UTF-8''|")?([^";\r\n]+)/i.exec(disposition);
  return match ? decodeURIComponent(match[1].replace(/"/g, '').trim()) : null;
}

export async function getContentExportCounts({ status = 'all', dateFrom = '', dateTo = '' } = {}) {
  const params = new URLSearchParams();
  params.set('status', status);
  if (dateFrom) params.set('dateFrom', dateFrom);
  if (dateTo) params.set('dateTo', dateTo);
  const response = await apiRequest(`/api/admin/content-export/counts?${params.toString()}`);
  return response?.data ?? null;
}

export async function downloadContentExport({ categories, format, status = 'all', dateFrom = '', dateTo = '' }) {
  const res = await apiRequest('/api/admin/content-export', {
    method: 'POST',
    raw: true,
    body: {
      categories,
      format,
      status,
      dateFrom: dateFrom || null,
      dateTo: dateTo || null,
    },
  });

  if (!res.ok) {
    // Backend membalas JSON error walau request biner; baca untuk pesan yang tepat.
    let body;
    try { body = await res.json(); } catch { body = null; }
    throw new ApiError(body?.error || 'Export gagal diproses.', res.status, body);
  }

  const blob = await res.blob();
  const filename = parseFilename(res.headers.get('content-disposition')) || `smktelkom-konten.${format}`;
  const total = Number(res.headers.get('x-export-records') || 0);
  return { blob, filename, total };
}

// Memicu unduhan blob di browser lalu membersihkan object URL.
export function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}