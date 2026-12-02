import { api } from './apiClient';

// Log teknis provider AI NEXA. Endpoint admin dilindungi requireAuth +
// requireAdmin + permission NEXA. Isi log tidak pernah memuat secret/PII.
export async function listProviderLogs({ page = 1, limit = 20, feature = '', operation = '', provider = '', status = '', errorCategory = '', startDate = '', endDate = '', sort = 'newest' } = {}) {
  const params = new URLSearchParams();
  params.set('page', String(page));
  params.set('limit', String(limit));
  params.set('sort', sort);
  if (feature) params.set('feature', feature);
  if (operation) params.set('operation', operation);
  if (provider) params.set('provider', provider);
  if (status) params.set('status', status);
  if (errorCategory) params.set('errorCategory', errorCategory);
  if (startDate) params.set('startDate', startDate);
  if (endDate) params.set('endDate', endDate);
  const response = await api.get(`/api/admin/nexa/logs?${params.toString()}`);
  return { data: response?.data ?? [], pagination: response?.pagination ?? null };
}

export async function getProviderLogSummary({ startDate = '', endDate = '' } = {}) {
  const params = new URLSearchParams();
  if (startDate) params.set('startDate', startDate);
  if (endDate) params.set('endDate', endDate);
  const response = await api.get(`/api/admin/nexa/logs/summary?${params.toString()}`);
  return response?.data ?? { total: 0, failed: 0, errorCategories: [] };
}

export async function deleteProviderLogs(ids) {
  return api.post('/api/admin/nexa/logs/bulk-delete', { ids });
}