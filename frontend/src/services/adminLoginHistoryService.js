import { api } from './apiClient';

// Endpoint admin dilindungi requireAuth + requireAdmin di backend. IP dan
// User-Agent hanya dikirim pada detail, tidak pernah pada list.
export async function listLoginHistory({
  page = 1,
  limit = 20,
  search = '',
  status = '',
  deviceType = '',
  userId = '',
  startDate = '',
  endDate = '',
  sort = 'newest',
} = {}) {
  const params = new URLSearchParams();
  params.set('page', String(page));
  params.set('limit', String(limit));
  params.set('sort', sort);
  if (search.trim()) params.set('search', search.trim());
  if (status) params.set('status', status);
  if (deviceType) params.set('deviceType', deviceType);
  if (userId) params.set('userId', userId);
  if (startDate) params.set('startDate', startDate);
  if (endDate) params.set('endDate', endDate);
  const response = await api.get(`/api/admin/login-history?${params.toString()}`);
  return { data: response?.data ?? [], pagination: response?.pagination ?? null };
}

export async function getLoginHistoryStats() {
  const response = await api.get('/api/admin/login-history/stats');
  return response?.data ?? null;
}

export async function getLoginHistoryDetail(id) {
  const response = await api.get(`/api/admin/login-history/${encodeURIComponent(id)}`);
  return response?.data ?? null;
}

export async function revokeLoginHistory(id) {
  const response = await api.post(`/api/admin/login-history/${encodeURIComponent(id)}/revoke`);
  return response?.data ?? null;
}

export async function deleteLoginHistory(id) {
  const response = await api.delete(`/api/admin/login-history/${encodeURIComponent(id)}`);
  return response?.data ?? null;
}

export async function bulkDeleteLoginHistory(scope) {
  const response = await api.post('/api/admin/login-history/bulk-delete', { scope, confirmation: true });
  return response?.data ?? null;
}