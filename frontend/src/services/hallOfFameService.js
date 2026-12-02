import { api } from './apiClient';
import { withUploadedImages } from './contentImage';

export const PROGRAM_KEAHLIAN_OPTIONS = ['RPL', 'PG', 'TKJT', 'TJAT'];

export const emptyHallOfFame = {
  nama: '',
  slug: '',
  jenisProfil: 'alumni',
  fotoUrl: '',
  kelas: '',
  prestasi: '',
  aktivitasSekarang: '',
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
  // Hanya field yang relevan untuk jenis profil terpilih yang dikirim, sehingga
  // data pelajar tidak pernah tertinggal saat form diganti ke alumni (dan
  // sebaliknya).
  const jenisProfil = data.jenisProfil === 'pelajar' ? 'pelajar' : 'alumni';
  const isPelajar = jenisProfil === 'pelajar';
  const normalizeProgram = (value) => value === 'TKJ' ? 'TKJT' : value;
  const payload = {
    nama: String(data.nama || '').trim(),
    slug: String(data.slug || '').trim(),
    jenisProfil,
    fotoUrl: nullable(data.fotoUrl),
    programKeahlian: normalizeProgram(nullable(data.programKeahlian)),
    namaInstansi: nullable(data.namaInstansi),
    logoInstansiUrl: nullable(data.logoInstansiUrl),
    deskripsi: nullable(data.deskripsi),
    urutan: Number(data.urutan) || 0,
    status: data.status === 'published' ? 'published' : 'draft',
    kelas: isPelajar ? nullable(data.kelas) : null,
    prestasi: isPelajar ? nullable(data.prestasi) : null,
    aktivitasSekarang: isPelajar ? nullable(data.aktivitasSekarang) : null,
    tahunLulus: isPelajar ? null : (nullable(data.tahunLulus) === null ? null : Number(data.tahunLulus)),
    jabatanSekarang: isPelajar ? null : nullable(data.jabatanSekarang),
    linkedinUrl: isPelajar ? null : nullable(data.linkedinUrl),
    // Kolom berkas sengaja dibawa ke payload internal agar
    // `withUploadedImages()` benar-benar menerima File/Blob dari form. Tanpa
    // ini, file dibuang sebelum unggahan dan URL lama (yang sudah dikosongkan
    // oleh input) tersimpan sebagai null.
    foto_url: data.foto_url,
    logo_instansi_url: data.logo_instansi_url,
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
