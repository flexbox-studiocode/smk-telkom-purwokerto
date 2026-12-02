import { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { slugify } from '../../../utils/slug';
import { isValidExternalUrl } from '../../../utils/externalUrl';
import { toDateKey } from '../../../utils/date';
import { IMAGE_ACCEPT } from '../../../utils/imageFile';
import SimpleImageField from '../../../components/dashboard/SimpleImageField';
import ThumbnailCropField from '../../../components/dashboard/ThumbnailCropField';
import RichTextEditor from '../../../components/dashboard/RichTextEditor';
import ContentImage from '../../../components/ContentImage';
import { emptyStudentProject, KATEGORI_OPTIONS, PROGRAM_KEAHLIAN_OPTIONS } from '../../../services/studentProjectService';

const inputClass = 'w-full rounded-lg border border-dark-200 px-3 py-2.5 text-sm text-dark-900 outline-none transition-colors placeholder:text-dark-400 focus:border-primary';
const labelClass = 'mb-1.5 block text-xs font-semibold text-dark-700';
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// Pratinjau galeri: file baru memakai object URL yang selalu di-revoke saat
// berganti, data existing memakai URL server apa adanya (tanpa object URL).
const GalleryPreview = ({ image, index }) => {
  const objectUrl = useMemo(() => (image.file ? URL.createObjectURL(image.file) : ''), [image.file]);
  useEffect(() => () => { if (objectUrl) URL.revokeObjectURL(objectUrl); }, [objectUrl]);
  return (
    <ContentImage
      src={image.file ? objectUrl : image.imageUrl}
      alt={`Pratinjau galeri ${index + 1}`}
      className="h-10 w-14 shrink-0 rounded object-cover"
      variant="umum"
    />
  );
};

const ProjectShowcaseForm = ({ initialData, onSubmit, onCancel, submitting }) => {
  const [form, setForm] = useState(() => ({
    ...emptyStudentProject,
    ...initialData,
    programKeahlian: initialData?.programKeahlian === 'TKJ' ? 'TKJT' : (initialData?.programKeahlian ?? ''),
    tanggal: toDateKey(initialData?.tanggal) || '',
    urutan: initialData?.urutan ?? 0,
    status: initialData?.status === 'published' ? 'published' : 'draft',
    teknologi: Array.isArray(initialData?.teknologi) ? initialData.teknologi.join(', ') : (initialData?.teknologi || ''),
    images: (initialData?.images || []).map((image) => ({ imageUrl: image.imageUrl || '', altText: image.altText || '', file: null })),
    members: (initialData?.members || []).map((member) => ({
      nama: member.nama || '',
      kelas: member.kelas || '',
      programKeahlian: member.programKeahlian === 'TKJ' ? 'TKJT' : (member.programKeahlian || ''),
    })),
    initialImages: (initialData?.images || []).map((image) => ({ imageUrl: image.imageUrl || '', altText: image.altText || '' })),
    initialMembers: (initialData?.members || []).map((member) => ({
      nama: member.nama || '',
      kelas: member.kelas || '',
      programKeahlian: member.programKeahlian === 'TKJ' ? 'TKJT' : (member.programKeahlian || ''),
    })),
  }));
  const [slugEdited, setSlugEdited] = useState(Boolean(initialData?.id));
  const [errors, setErrors] = useState({});
  const [thumbnailFile, setThumbnailFile] = useState(null);
  const [mainFile, setMainFile] = useState(null);

  const update = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: '' }));
  };

  const handleTitleChange = (value) => {
    setForm((current) => ({ ...current, judul: value, ...(slugEdited ? {} : { slug: slugify(value) }) }));
    setErrors((current) => ({ ...current, judul: '', slug: '' }));
  };

  const updateImage = (index, field, value) => {
    setForm((current) => ({
      ...current,
      images: current.images.map((image, i) => (i === index ? { ...image, [field]: value } : image)),
    }));
  };

  // Berkas galeri yang baru dipilih dipakai lebih dulu saat unggah, tetapi
  // `imageUrl` tidak dikosongkan agar membatalkan berkas baru mengembalikan
  // gambar existing tanpa kehilangan URL.
  const setImageFile = (index, file) => {
    setForm((current) => ({
      ...current,
      images: current.images.map((image, i) => (i === index ? { ...image, file } : image)),
    }));
  };

  const addImage = () => update('images', [...form.images, { imageUrl: '', altText: '', file: null }]);
  const removeImage = (index) => update('images', form.images.filter((_, i) => i !== index));

  const updateMember = (index, field, value) => {
    setForm((current) => ({
      ...current,
      members: current.members.map((member, i) => (i === index ? { ...member, [field]: value } : member)),
    }));
    setErrors((current) => ({ ...current, members: '' }));
  };
  const addMember = () => update('members', [...form.members, { nama: '', kelas: '', programKeahlian: '' }]);
  const removeMember = (index) => update('members', form.members.filter((_, i) => i !== index));

  const validate = () => {
    const next = {};
    if (!form.judul.trim()) next.judul = 'Judul proyek wajib diisi.';
    if (!form.slug.trim()) next.slug = 'Slug wajib diisi.';
    else if (!SLUG_PATTERN.test(form.slug.trim())) next.slug = 'Slug hanya huruf kecil, angka, dan tanda hubung.';
    if (!form.deskripsi.trim()) next.deskripsi = 'Deskripsi wajib diisi.';
    if (form.demoUrl?.trim() && !isValidExternalUrl(form.demoUrl.trim())) next.demoUrl = 'Gunakan URL HTTP/HTTPS yang valid.';
    if (form.repositoryUrl?.trim() && !isValidExternalUrl(form.repositoryUrl.trim())) next.repositoryUrl = 'Gunakan URL HTTP/HTTPS yang valid.';
    if (form.members.some((member) => !member.nama.trim())) next.members = 'Nama anggota wajib diisi atau hapus baris yang kosong.';
    return next;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitting) return;
    const next = validate();
    if (Object.keys(next).length > 0) { setErrors(next); return; }
    const submitError = await onSubmit({
      ...form,
      slug: form.slug.trim(),
      urutan: Number(form.urutan) || 0,
      teknologi: form.teknologi.trim() || null,
      tanggal: form.tanggal || null,
      thumbnail_file: thumbnailFile,
      gambar_utama_file: mainFile,
      images: form.images.filter((image) => image.file || image.imageUrl?.trim()),
      members: form.members
        .filter((member) => member.nama.trim())
        .map((member, index) => ({ ...member, urutan: index })),
      initialImages: form.initialImages,
      initialMembers: form.initialMembers,
    });
    if (submitError) setErrors({ submit: submitError });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="project-judul" className={labelClass}>Judul proyek *</label>
          <input id="project-judul" value={form.judul} onChange={(event) => handleTitleChange(event.target.value)} className={inputClass} required autoFocus />
          {errors.judul && <p className="mt-1 text-xs text-primary-700">{errors.judul}</p>}
        </div>
        <div>
          <label htmlFor="project-slug" className={labelClass}>Slug *</label>
          <input id="project-slug" value={form.slug} onChange={(event) => { setSlugEdited(true); update('slug', event.target.value); }} className={inputClass} placeholder="nama-proyek" required />
          {errors.slug && <p className="mt-1 text-xs text-primary-700">{errors.slug}</p>}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="project-kategori" className={labelClass}>Kategori</label>
          <select id="project-kategori" value={form.kategori || ''} onChange={(event) => update('kategori', event.target.value)} className={inputClass}>
            <option value="">Pilih kategori</option>
            {KATEGORI_OPTIONS.map((option) => <option key={option} value={option}>{option}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="project-program" className={labelClass}>Program keahlian</label>
          <select id="project-program" value={form.programKeahlian || ''} onChange={(event) => update('programKeahlian', event.target.value)} className={inputClass}>
            <option value="">Pilih jurusan</option>
            {PROGRAM_KEAHLIAN_OPTIONS.map((option) => <option key={option} value={option}>{option}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="project-tanggal" className={labelClass}>Tanggal</label>
          <input id="project-tanggal" type="date" value={form.tanggal} onChange={(event) => update('tanggal', event.target.value)} className={inputClass} />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="project-tim" className={labelClass}>Nama tim (opsional)</label>
          <input id="project-tim" value={form.namaTim || ''} onChange={(event) => update('namaTim', event.target.value)} className={inputClass} placeholder="Flexbox" />
        </div>
      </div>

      <fieldset className="rounded-xl border border-dark-200 p-4">
        <legend className="px-1 text-xs font-semibold text-dark-700">Anggota Tim / Siswa</legend>
        <p className="mb-3 text-[11px] text-dark-500">Tambahkan setiap siswa yang mengerjakan proyek. Urutan mengikuti baris.</p>
        <div className="space-y-3">
          {form.members.map((member, index) => (
            <div key={index} className="grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]">
              <input value={member.nama} onChange={(event) => updateMember(index, 'nama', event.target.value)} className={inputClass} placeholder="Nama anggota" aria-label={`Nama anggota ${index + 1}`} />
              <input value={member.kelas} onChange={(event) => updateMember(index, 'kelas', event.target.value)} className={inputClass} placeholder="Kelas" aria-label={`Kelas anggota ${index + 1}`} />
              <select value={member.programKeahlian} onChange={(event) => updateMember(index, 'programKeahlian', event.target.value)} className={inputClass} aria-label={`Program keahlian anggota ${index + 1}`}>
                <option value="">Pilih jurusan</option>
                {PROGRAM_KEAHLIAN_OPTIONS.map((option) => <option key={option} value={option}>{option}</option>)}
              </select>
              <button type="button" onClick={() => removeMember(index)} className="inline-flex items-center justify-center rounded-lg border border-dark-200 px-3 text-dark-600 hover:border-primary hover:text-primary" aria-label={`Hapus anggota ${index + 1}`}>
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          ))}
          {form.members.length === 0 && <p className="text-[11px] text-dark-500">Belum ada anggota.</p>}
        </div>
        {errors.members && <p className="mt-2 text-xs text-primary-700">{errors.members}</p>}
        <button type="button" onClick={addMember} className="mt-3 inline-flex items-center gap-2 rounded-lg border border-dark-200 bg-white px-3 py-2 text-xs font-bold text-dark-700 hover:border-primary hover:text-primary">
          <Plus className="h-4 w-4" aria-hidden="true" />
          Tambah Anggota
        </button>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <ThumbnailCropField label="Thumbnail" value={form.thumbnailUrl} file={thumbnailFile} onUrlChange={(value) => update('thumbnailUrl', value)} onFileChange={setThumbnailFile} onValidityChange={() => {}} disabled={submitting} />
        <SimpleImageField label="Gambar utama" value={form.gambarUtamaUrl} file={mainFile} onUrlChange={(value) => update('gambarUtamaUrl', value)} onFileChange={setMainFile} disabled={submitting} />
      </div>

      <div>
        <label htmlFor="project-ringkasan" className={labelClass}>Ringkasan</label>
        <textarea id="project-ringkasan" value={form.ringkasan || ''} onChange={(event) => update('ringkasan', event.target.value)} rows={2} className={inputClass} placeholder="Ringkasan singkat proyek yang tampil di kartu." />
      </div>

      <div>
        <label htmlFor="project-deskripsi" className={labelClass}>Deskripsi *</label>
        <RichTextEditor id="project-deskripsi" value={form.deskripsi || ''} onChange={(event) => update('deskripsi', event.target.value)} disabled={submitting} />
        {errors.deskripsi && <p className="mt-1 text-xs text-primary-700">{errors.deskripsi}</p>}
      </div>

      <div>
        <label htmlFor="project-teknologi" className={labelClass}>Teknologi</label>
        <input id="project-teknologi" value={form.teknologi} onChange={(event) => update('teknologi', event.target.value)} className={inputClass} placeholder="React, Node.js, MySQL" />
        <p className="mt-1 text-[11px] text-dark-500">Pisahkan dengan koma.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="project-demo" className={labelClass}>URL demo</label>
          <input id="project-demo" type="url" value={form.demoUrl || ''} onChange={(event) => update('demoUrl', event.target.value)} className={inputClass} placeholder="https://..." />
          {errors.demoUrl && <p className="mt-1 text-xs text-primary-700">{errors.demoUrl}</p>}
        </div>
        <div>
          <label htmlFor="project-repo" className={labelClass}>URL repository</label>
          <input id="project-repo" type="url" value={form.repositoryUrl || ''} onChange={(event) => update('repositoryUrl', event.target.value)} className={inputClass} placeholder="https://github.com/..." />
          {errors.repositoryUrl && <p className="mt-1 text-xs text-primary-700">{errors.repositoryUrl}</p>}
        </div>
      </div>

      <fieldset className="rounded-xl border border-dark-200 p-4">
        <legend className="px-1 text-xs font-semibold text-dark-700">Galeri foto (opsional)</legend>
        <p className="mb-3 text-[11px] text-dark-500">Tambahkan URL gambar lewat unggahan konten atau URL publik.</p>
        <div className="space-y-3">
          {form.images.map((image, index) => (
            <div key={index} className="grid gap-2 rounded-lg border border-dark-100 p-2 sm:grid-cols-[1fr_1fr_auto_auto]">
              <div className="flex min-w-0 items-center gap-2">
                <GalleryPreview image={image} index={index} />
                <input value={image.imageUrl || ''} onChange={(event) => updateImage(index, 'imageUrl', event.target.value)} className={inputClass} placeholder="https://.../foto.jpg" aria-label={`URL gambar ${index + 1}`} disabled={Boolean(image.file)} />
              </div>
              <input value={image.altText} onChange={(event) => updateImage(index, 'altText', event.target.value)} className={inputClass} placeholder="Teks alternatif" aria-label={`Teks alternatif gambar ${index + 1}`} />
              <label className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-dark-200 px-2 text-[11px] font-semibold text-dark-600 hover:border-primary hover:text-primary">
                {image.file ? 'Ganti' : 'Unggah'}
                <input type="file" accept={IMAGE_ACCEPT} className="sr-only" aria-label={`Unggah gambar galeri ${index + 1}`} onChange={(event) => {
                  const file = event.target.files?.[0] ?? null;
                  event.target.value = '';
                  if (!file) return;
                  setImageFile(index, file);
                }} />
              </label>
              <button type="button" onClick={() => removeImage(index)} className="inline-flex items-center justify-center rounded-lg border border-dark-200 px-3 text-dark-600 hover:border-primary hover:text-primary" aria-label={`Hapus gambar ${index + 1}`}>
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
              {image.file && (
                <p className="col-span-full flex flex-wrap items-center gap-2 text-[11px] text-dark-500 sm:col-span-3">
                  <span>Berkas baru: {image.file.name}</span>
                  <button type="button" onClick={() => setImageFile(index, null)} className="font-semibold text-primary underline underline-offset-2">Batalkan berkas baru</button>
                </p>
              )}
            </div>
          ))}
        </div>
        <button type="button" onClick={addImage} className="mt-3 inline-flex items-center gap-2 rounded-lg border border-dark-200 bg-white px-3 py-2 text-xs font-bold text-dark-700 hover:border-primary hover:text-primary">
          <Plus className="h-4 w-4" aria-hidden="true" />
          Tambah gambar
        </button>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="project-urutan" className={labelClass}>Urutan tampil</label>
          <input id="project-urutan" type="number" min="0" value={form.urutan} onChange={(event) => update('urutan', event.target.value)} className={inputClass} />
        </div>
        <div>
          <label htmlFor="project-status" className={labelClass}>Status publikasi</label>
          <select id="project-status" value={form.status} onChange={(event) => update('status', event.target.value)} className={inputClass}>
            <option value="draft">Draft (tidak tampil)</option>
            <option value="published">Published (tampil di website)</option>
          </select>
        </div>
      </div>

      {errors.submit && <p role="alert" className="text-xs text-primary-700">{errors.submit}</p>}
      <div className="flex flex-col-reverse gap-2 border-t border-dark-100 pt-4 sm:flex-row sm:justify-end">
        <button type="button" onClick={onCancel} disabled={submitting} className="rounded-lg border border-dark-200 px-4 py-2.5 text-xs font-bold text-dark-600 transition-colors hover:border-dark-400 disabled:opacity-50">Batal</button>
        <button type="submit" disabled={submitting} className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-primary-800 disabled:cursor-not-allowed disabled:opacity-60">
          {submitting ? 'Menyimpan...' : 'Simpan Proyek'}
        </button>
      </div>
    </form>
  );
};

export default ProjectShowcaseForm;