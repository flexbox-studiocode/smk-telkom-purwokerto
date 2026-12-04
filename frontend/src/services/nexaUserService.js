import { api } from './apiClient';

// Direktori pengguna NEXA. Endpoint admin dilindungi requireAuth + requireAdmin;
// nomor HP hanya diminta pada detail, tidak pernah ikut daftar.
export async function listNexaUsers({ page = 1, limit = 20, search = '', category = '' } = {}) {
  const params = new URLSearchParams();
  params.set('page', String(page));
  params.set('limit', String(limit));
  if (search.trim()) params.set('search', search.trim());
  if (category) params.set('category', category);
  const response = await api.get(`/api/admin/nexa-users?${params.toString()}`);
  return { data: response?.data ?? [], pagination: response?.pagination ?? null };
}

export async function getNexaUser(id) {
  const response = await api.get(`/api/admin/nexa-users/${encodeURIComponent(id)}`);
  return response?.data ?? null;
}

// Hapus profil beserta sesi aktifnya. Izin `nexa.users.delete` diperiksa di
// server; aksi ini tidak dapat dibatalkan.
export async function deleteNexaUser(id) {
  const response = await api.delete(`/api/admin/nexa-users/${encodeURIComponent(id)}`);
  return response?.data ?? null;
}