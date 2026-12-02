import { api } from './apiClient';

// Analitik penggunaan AI NEXA. Semua agregasi dilakukan di backend (SQL/Prisma).
// Frontend hanya menerima ringkasan angka dan data seri grafik, bukan pesan.
export async function getAnalyticsSummary({ startDate = '', endDate = '' } = {}) {
  const params = new URLSearchParams();
  if (startDate) params.set('startDate', startDate);
  if (endDate) params.set('endDate', endDate);
  const response = await api.get(`/api/admin/nexa/analytics?${params.toString()}`);
  return response?.data ?? { summary: {}, series: [], topics: [], providers: [] };
}