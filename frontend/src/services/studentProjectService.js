import { api } from './apiClient';

export const PROGRAM_KEAHLIAN_OPTIONS = ['RPL', 'PG', 'TKJT', 'TJAT'];
export const KATEGORI_OPTIONS = ['Aplikasi Web', 'Aplikasi Mobile', 'Game', 'IoT', 'Jaringan', 'Desain', 'Lainnya'];

export const emptyStudentProject = {
  judul: '',
  slug: '',
  thumbnailUrl: '',
  gambarUtamaUrl: '',
  ringkasan: '',
  deskripsi: '',
  namaSiswa: '',
  namaTim: '',
  kelas: '',
  programKeahlian: '',
  kategori: '',
  teknologi: '',
  demoUrl: '',
  repositoryUrl: '',
  tanggal: '',
  urutan: 0,
  status: 'draft',
  images: [],
  members: [],
};

const nullable = (value) => {
  if (value === undefined || value === null) return null;
  const text = typeof value === 'string' ? value.trim() : value;
  return text === '' ? null : text;
};

async function upload(file) {
  if (!file) return '';
  const uploaded = await api.upload('/api/uploads/content', file);
  if (!uploaded?.url) throw new Error('Unggahan gambar tidak mengembalikan URL.');
  return uploaded.url;
}

const parse = async (data) => {
  const normalizeProgram = (value) => value === 'TKJ' ? 'TKJT' : value;
  const thumbnailUrl = (await upload(data.thumbnail_file)) || nullable(data.thumbnailUrl);
  const gambarUtamaUrl = (await upload(data.gambar_utama_file)) || nullable(data.gambarUtamaUrl);
  const images = [];
  // Unggahan galeri berurutan menjaga urutan tampil.
  for (const [index, image] of (data.images || []).entries()) {
    const imageUrl = (await upload(image.file)) || nullable(image.imageUrl);
    if (imageUrl) images.push({ imageUrl, altText: nullable(image.altText), urutan: image.urutan ?? index });
  }
  // Anggota tim disimpan sebagai relasi terpisah; urutan mengikuti posisi baris.
  const members = (data.members || [])
    .map((member, index) => ({
      nama: String(member.nama || '').trim(),
      kelas: nullable(member.kelas),
      programKeahlian: normalizeProgram(nullable(member.programKeahlian)),
      urutan: Number(member.urutan ?? index) || 0,
    }))
    .filter((member) => member.nama);
  return {
    judul: String(data.judul || '').trim(),
    slug: String(data.slug || '').trim(),
    thumbnailUrl,
    gambarUtamaUrl,
    ringkasan: nullable(data.ringkasan),
    deskripsi: String(data.deskripsi || '').trim(),
    namaSiswa: nullable(data.namaSiswa),
    namaTim: nullable(data.namaTim),
    kelas: nullable(data.kelas),
    programKeahlian: normalizeProgram(nullable(data.programKeahlian)),
    kategori: nullable(data.kategori),
    teknologi: nullable(data.teknologi),
    demoUrl: nullable(data.demoUrl),
    repositoryUrl: nullable(data.repositoryUrl),
    tanggal: nullable(data.tanggal),
    urutan: Number(data.urutan) || 0,
    status: data.status === 'published' ? 'published' : 'draft',
    images,
    members,
  };
};

const asList = (response) => ({ data: response.data ?? [], pagination: response.pagination ?? { total: response.data?.length ?? 0 } });

export async function getStudentProjects({ page = 1, limit = 100, search = '', category = '', program = '' } = {}) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (search) params.set('search', search);
  if (category) params.set('category', category);
  if (program) params.set('program', program);
  return asList(await api.get(`/api/student-projects?${params.toString()}`));
}

export async function getStudentProjectsAdmin({ page = 1, limit = 100, search = '', category = '', program = '', status = '' } = {}) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (search) params.set('search', search);
  if (category) params.set('category', category);
  if (program) params.set('program', program);
  if (status) params.set('status', status);
  return asList(await api.get(`/api/admin/student-projects?${params.toString()}`));
}

export async function getStudentProjectBySlug(slug) {
  const response = await api.get(`/api/student-projects/${encodeURIComponent(slug)}`);
  return response.data;
}

export async function createStudentProject(data) {
  const response = await api.post('/api/admin/student-projects', await parse(data));
  return response.data;
}

export async function updateStudentProject(id, data) {
  const response = await api.patch(`/api/admin/student-projects/${encodeURIComponent(id)}`, await parse(data));
  return response.data;
}

export async function deleteStudentProject(id) {
  return api.delete(`/api/admin/student-projects/${encodeURIComponent(id)}`);
}
