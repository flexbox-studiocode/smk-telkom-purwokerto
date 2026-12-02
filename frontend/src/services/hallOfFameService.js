import { api } from './apiClient';
import { withUploadedImages } from './contentImage';

export const PROGRAM_KEAHLIAN_OPTIONS = ['RPL', 'PG', 'TKJ', 'TJAT', 'Umum'];

export const emptyHallOfFame = {
  nama: '',
  slug: '',
  fotoUrl: '',
  tahunLulus: '',
  programKeahlian: '',
  jabatanSekarang: '',
  namaInstansi: '',
  logoInstansiUrl: '',
  deskripsi: '',
  linkedinUrl: '',
  urutan: 0,
  status: 'draft',
};

const nullable = (value) => {
  if (value === undefined || value === null) return null;
  const text = typeof value === 'string' ? value.trim() : value;
  return text === '' ? null : text;
};

const parse = (data) => {
  const payload = {
    nama: String(data.nama || '').trim(),
    slug: String(data.slug || '').trim(),
    fotoUrl: nullable(data.fotoUrl),
    tahunLulus: nullable(data.tahunLulus) === null ? null : Number(data.tahunLulus),
    programKeahlian: nullable(data.programKeahlian),
    jabatanSekarang: nullable(data.jabatanSekarang),
    namaInstansi: nullable(data.namaInstansi),
    logoInstansiUrl: nullable(data.logoInstansiUrl),
    deskripsi: nullable(data.deskripsi),
    linkedinUrl: nullable(data.linkedinUrl),
    urutan: Number(data.urutan) || 0,
    status: data.status === 'published' ? 'published' : 'draft',
  };
  return withUploadedImages(payload, [['foto_url', 'fotoUrl'], ['logo_instansi_url', 'logoInstansiUrl']]);
};

export async function getHallOfFame({ page = 1, limit = 100, search = '', status = '' } = {}) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (search) params.set('search', search);
  if (status) params.set('status', status);
  const response = await api.get(`/api/hall-of-fame?${params.toString()}`);
  return { data: response.data ?? [], pagination: response.pagination ?? { total: response.data?.length ?? 0 } };
}

export async function getHallOfFameBySlug(slug) {
  const response = await api.get(`/api/hall-of-fame/${encodeURIComponent(slug)}`);
  return response.data;
}

export async function createHallOfFame(data) {
  const response = await api.post('/api/hall-of-fame', await parse(data));
  return response.data;
}

export async function updateHallOfFame(id, data) {
  const response = await api.patch(`/api/hall-of-fame/${encodeURIComponent(id)}`, await parse(data));
  return response.data;
}

export async function deleteHallOfFame(id) {
  return api.delete(`/api/hall-of-fame/${encodeURIComponent(id)}`);
}
