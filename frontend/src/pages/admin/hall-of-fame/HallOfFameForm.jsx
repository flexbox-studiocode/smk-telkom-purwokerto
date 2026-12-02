import { useState } from 'react';
import { slugify } from '../../../utils/slug';
import { isValidExternalUrl } from '../../../utils/externalUrl';
import ImageUploadField from '../../../components/dashboard/ImageUploadField';
import SimpleImageField from '../../../components/dashboard/SimpleImageField';
import RichTextEditor from '../../../components/dashboard/RichTextEditor';
import { richTextToPlain } from '../../../utils/richText';
import { emptyHallOfFame, PROGRAM_KEAHLIAN_OPTIONS } from '../../../services/hallOfFameService';

const inputClass = 'w-full rounded-lg border border-dark-200 px-3 py-2.5 text-sm text-dark-900 outline-none transition-colors placeholder:text-dark-400 focus:border-primary';
const labelClass = 'mb-1.5 block text-xs font-semibold text-dark-700';
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const HallOfFameForm = ({ initialData, onSubmit, onCancel, submitting }) => {
  const [form, setForm] = useState(() => ({
    ...emptyHallOfFame,
    ...initialData,
    tahunLulus: initialData?.tahunLulus ?? '',
    urutan: initialData?.urutan ?? 0,
    status: initialData?.status === 'published' ? 'published' : 'draft',
  }));
  const [slugEdited, setSlugEdited] = useState(Boolean(initialData?.id));
  const [errors, setErrors] = useState({});
  const [fotoFile, setFotoFile] = useState(null);
  const [logoFile, setLogoFile] = useState(null);

  const update = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: '' }));
  };

  const handleNameChange = (value) => {
    setForm((current) => ({ ...current, nama: value, ...(slugEdited ? {} : { slug: slugify(value) }) }));
    setErrors((current) => ({ ...current, nama: '', slug: '' }));
  };

  const validate = () => {
    const next = {};
    if (!form.nama.trim()) next.nama = 'Nama alumni wajib diisi.';
    if (!form.slug.trim()) next.slug = 'Slug wajib diisi.';
    else if (!SLUG_PATTERN.test(form.slug.trim())) next.slug = 'Slug hanya huruf kecil, angka, dan tanda hubung.';
    if (form.tahunLulus !== '' && (Number.isNaN(Number(form.tahunLulus)) || Number(form.tahunLulus) < 1950 || Number(form.tahunLulus) > 2100)) next.tahunLulus = 'Tahun lulus tidak valid.';
    if (form.linkedinUrl?.trim() && !isValidExternalUrl(form.linkedinUrl.trim())) next.linkedinUrl = 'Gunakan URL HTTP/HTTPS yang valid.';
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
      tahunLulus: form.tahunLulus === '' ? null : Number(form.tahunLulus),
      urutan: Number(form.urutan) || 0,
      foto_url: fotoFile,
      logo_instansi_url: logoFile,
    });
    if (submitError) setErrors({ submit: submitError });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="hof-nama" className={labelClass}>Nama lengkap *</label>
          <input id="hof-nama" value={form.nama} onChange={(event) => handleNameChange(event.target.value)} className={inputClass} required autoFocus />
          {errors.nama && <p className="mt-1 text-xs text-primary-700">{errors.nama}</p>}
        </div>
        <div>
          <label htmlFor="hof-slug" className={labelClass}>Slug *</label>
          <input id="hof-slug" value={form.slug} onChange={(event) => { setSlugEdited(true); update('slug', event.target.value); }} className={inputClass} placeholder="nama-alumni" required />
          {errors.slug && <p className="mt-1 text-xs text-primary-700">{errors.slug}</p>}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="hof-tahun" className={labelClass}>Tahun lulus</label>
          <input id="hof-tahun" type="number" min="1950" max="2100" value={form.tahunLulus} onChange={(event) => update('tahunLulus', event.target.value)} className={inputClass} placeholder="2020" />
          {errors.tahunLulus && <p className="mt-1 text-xs text-primary-700">{errors.tahunLulus}</p>}
        </div>
        <div>
          <label htmlFor="hof-program" className={labelClass}>Program keahlian</label>
          <select id="hof-program" value={form.programKeahlian || ''} onChange={(event) => update('programKeahlian', event.target.value)} className={inputClass}>
            <option value="">Pilih jurusan</option>
            {PROGRAM_KEAHLIAN_OPTIONS.map((option) => <option key={option} value={option}>{option}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="hof-urutan" className={labelClass}>Urutan tampil</label>
          <input id="hof-urutan" type="number" min="0" value={form.urutan} onChange={(event) => update('urutan', event.target.value)} className={inputClass} />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="hof-jabatan" className={labelClass}>Jabatan / profesi saat ini</label>
          <input id="hof-jabatan" value={form.jabatanSekarang || ''} onChange={(event) => update('jabatanSekarang', event.target.value)} className={inputClass} placeholder="Software Engineer" />
        </div>
        <div>
          <label htmlFor="hof-instansi" className={labelClass}>Nama instansi</label>
          <input id="hof-instansi" value={form.namaInstansi || ''} onChange={(event) => update('namaInstansi', event.target.value)} className={inputClass} placeholder="PT Telkom Indonesia" />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <ImageUploadField label="Foto alumni" value={form.fotoUrl} file={fotoFile} onUrlChange={(value) => update('fotoUrl', value)} onFileChange={setFotoFile} onValidityChange={() => {}} disabled={submitting} coverAspect={1} />
        <SimpleImageField label="Logo instansi" value={form.logoInstansiUrl} file={logoFile} onUrlChange={(value) => update('logoInstansiUrl', value)} onFileChange={setLogoFile} disabled={submitting} previewClassName="max-h-20" />
      </div>

      <div>
        <label htmlFor="hof-deskripsi" className={labelClass}>Deskripsi / cerita alumni</label>
        <RichTextEditor id="hof-deskripsi" value={form.deskripsi || ''} onChange={(event) => update('deskripsi', event.target.value)} disabled={submitting} />
        {richTextToPlain(form.deskripsi || '').length === 0 && <p className="mt-1 text-[11px] text-dark-500">Opsional. Deskripsi ditampilkan di halaman detail alumni.</p>}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="hof-linkedin" className={labelClass}>URL LinkedIn (opsional)</label>
          <input id="hof-linkedin" type="url" value={form.linkedinUrl || ''} onChange={(event) => update('linkedinUrl', event.target.value)} className={inputClass} placeholder="https://www.linkedin.com/in/..." />
          {errors.linkedinUrl && <p className="mt-1 text-xs text-primary-700">{errors.linkedinUrl}</p>}
        </div>
        <div>
          <label htmlFor="hof-status" className={labelClass}>Status publikasi</label>
          <select id="hof-status" value={form.status} onChange={(event) => update('status', event.target.value)} className={inputClass}>
            <option value="draft">Draft (tidak tampil)</option>
            <option value="published">Published (tampil di website)</option>
          </select>
        </div>
      </div>

      {errors.submit && <p role="alert" className="text-xs text-primary-700">{errors.submit}</p>}
      <div className="flex flex-col-reverse gap-2 border-t border-dark-100 pt-4 sm:flex-row sm:justify-end">
        <button type="button" onClick={onCancel} disabled={submitting} className="rounded-lg border border-dark-200 px-4 py-2.5 text-xs font-bold text-dark-600 transition-colors hover:border-dark-400 disabled:opacity-50">Batal</button>
        <button type="submit" disabled={submitting} className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-primary-800 disabled:cursor-not-allowed disabled:opacity-60">
          {submitting ? 'Menyimpan...' : 'Simpan Alumni'}
        </button>
      </div>
    </form>
  );
};

export default HallOfFameForm;
