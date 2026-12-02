import { api } from './apiClient';

// Riwayat percakapan NEXA. Endpoint admin dilindungi requireAuth + requireAdmin
// + permission NEXA; nomor HP di daftar sudah disamarkan oleh backend.
export async function listConversations({ page = 1, limit = 20, search = '', organization = '', startDate = '', endDate = '', provider = '', model = '', status = '', sort = 'newest' } = {}) {
  const params = new URLSearchParams();
  params.set('page', String(page));
  params.set('limit', String(limit));
  params.set('sort', sort);
  if (search.trim()) params.set('search', search.trim());
  if (organization.trim()) params.set('organization', organization.trim());
  if (provider) params.set('provider', provider);
  if (model) params.set('model', model);
  if (status) params.set('status', status);
  if (startDate) params.set('startDate', startDate);
  if (endDate) params.set('endDate', endDate);
  const response = await api.get(`/api/admin/nexa/conversations?${params.toString()}`);
  return { data: response?.data ?? [], pagination: response?.pagination ?? null };
}

export async function getConversation(id) {
  const response = await api.get(`/api/admin/nexa/conversations/${encodeURIComponent(id)}`);
  return response?.data ?? null;
}

export async function deleteConversation(id) {
  return api.delete(`/api/admin/nexa/conversations/${encodeURIComponent(id)}`);
}