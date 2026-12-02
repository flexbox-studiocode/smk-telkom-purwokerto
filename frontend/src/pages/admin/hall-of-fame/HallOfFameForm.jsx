import { useState } from 'react';
import { GraduationCap, School } from 'lucide-react';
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

// Nilai field yang hanya berlaku untuk satu jenis profil. Saat jenis profil
// diganti, field ini dikosongkan agar tidak ikut terkirim ke data baru.
const PELAJAR_ONLY = { tahunLulus: '', jabatanSekarang: '', linkedinUrl: '' };
const ALUMNI_ONLY = { kelas: '', prestasi: '', aktivitasSekarang: '' };

const HallOfFameForm = ({ initialData, onSubmit, onCancel, submitting, usedOrders = [], currentId = null }) => {
  const [form, setForm] = useState(() => ({
    ...emptyHallOfFame,
    ...initialData,
    jenisProfil: initialData?.jenisProfil === 'pelajar' ? 'pelajar' : 'alumni',
    programKeahlian: initialData?.programKeahlian === 'TKJ' ? 'TKJT' : (initialData?.programKeahlian ?? ''),
    tahunLulus: initialData?.tahunLulus ?? '',
    urutan: initialData?.urutan ?? 0,
    status: initialData?.status === 'published' ? 'published' : 'draft',
  }));
  const [slugEdited, setSlugEdited] = useState(Boolean(initialData?.id));
  const [errors, setErrors] = useState({});
  const [fotoFile, setFotoFile] = useState(null);
  const [logoFile, setLogoFile] = useState(null);

  const isPelajar = form.jenisProfil === 'pelajar';

  const update = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: '' }));
  };

  const handleNameChange = (value) => {
    setForm((current) => ({ ...current, nama: value, ...(slugEdited ? {} : { slug: slugify(value) }) }));
    setErrors((current) => ({ ...current, nama: '', slug: '' }));
  };

  const changeProfileType = (jenisProfil) => {
    if (jenisProfil === form.jenisProfil) return;
    setForm((current) => ({
      ...current,
      jenisProfil,
      ...(jenisProfil === 'pelajar' ? PELAJAR_ONLY : ALUMNI_ONLY),
    }));
    setErrors((current) => ({ ...current, kelas: '', tahunLulus: '', programKeahlian: '' }));
  };

  // Nomor urutan milik data ini sendiri tetap dianggap tersedia saat edit.
  const takenOrders = usedOrders.filter((order) => order.urutan !== undefined && order.id !== (currentId ?? initialData?.id));
  const orderTaken = takenOrders.some((order) => Number(order.urutan) === Number(form.urutan));
  const availableOrders = Array.from({ length: 20 }, (_, index) => index + 1)
    .filter((order) => !takenOrders.some((taken) => Number(taken.urutan) === order))
    .slice(0, 10);

  const validate = () => {
    const next = {};
    if (!form.nama.trim()) next.nama = 'Nama lengkap wajib diisi.';
    if (!form.slug.trim()) next.slug = 'Slug wajib diisi.';
    else if (!SLUG_PATTERN.test(form.slug.trim())) next.slug = 'Slug hanya huruf kecil, angka, dan tanda hubung.';
    if (isPelajar) {
      if (!form.programKeahlian?.trim()) next.programKeahlian = 'Program keahlian wajib diisi untuk pelajar.';
      if (!form.kelas?.trim()) next.kelas = 'Kelas wajib diisi untuk pelajar.';
    } else {
      if (form.tahunLulus === '' || form.tahunLulus === null) next.tahunLulus = 'Tahun lulus wajib diisi untuk alumni.';
      else if (Number.isNaN(Number(form.tahunLulus)) || Number(form.tahunLulus) < 1950 || Number(form.tahunLulus) > 2100) next.tahunLulus = 'Tahun lulus tidak valid.';
    }
    if (form.linkedinUrl?.trim() && !isValidExternalUrl(form.linkedinUrl.trim())) next.linkedinUrl = 'Gunakan URL HTTP/HTTPS yang valid.';
    if (orderTaken) next.urutan = 'Nomor urutan ini sudah digunakan oleh profil Hall of Fame lain. Silakan gunakan nomor urutan yang berbeda.';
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
      tahunLulus: form.tahunLulus === '' || form.tahunLulus === null ? null : Number(form.tahunLulus),
      urutan: Number(form.urutan) || 0,
      foto_url: fotoFile,
      logo_instansi_url: logoFile,
    });
    if (submitError) setErrors({ submit: submitError });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <fieldset>
        <legend className={labelClass}>Jenis profil *</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {[
            { value: 'pelajar', label: 'Pelajar', desc: 'Siswa yang masih aktif bersekolah.', icon: School },
            { value: 'alumni', label: 'Alumni', desc: 'Lulusan dengan perjalanan karier.', icon: GraduationCap },
          ].map(({ value, label, desc, icon: Icon }) => (
            <label key={value} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors ${form.jenisProfil === value ? 'border-primary bg-primary-50' : 'border-dark-200 hover:border-dark-300'}`}>
              <input type="radio" name="hof-jenis-profil" value={value} checked={form.jenisProfil === value} onChange={() => changeProfileType(value)} className="mt-1 h-4 w-4 accent-primary" disabled={submitting} />
              <span className="min-w-0">
                <span className="flex items-center gap-2 text-sm font-bold text-dark-900"><Icon className="h-4 w-4 text-primary" aria-hidden="true" />{label}</span>
                <span className="mt-0.5 block text-[11px] leading-snug text-dark-500">{desc}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="hof-nama" className={labelClass}>Nama lengkap *</label>
          <input id="hof-nama" value={form.nama} onChange={(event) => handleNameChange(event.target.value)} className={inputClass} required autoFocus />
          {errors.nama && <p className="mt-1 text-xs text-primary-700">{errors.nama}</p>}
        </div>
        <div>
          <label htmlFor="hof-slug" className={labelClass}>Slug *</label>
          <input id="hof-slug" value={form.slug} onChange={(event) => { setSlugEdited(true); update('slug', event.target.value); }} className={inputClass} placeholder="nama-profil" required />
          {errors.slug && <p className="mt-1 text-xs text-primary-700">{errors.slug}</p>}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="hof-program" className={labelClass}>Program keahlian {isPelajar ? '*' : ''}</label>
          <select id="hof-program" value={form.programKeahlian || ''} onChange={(event) => update('programKeahlian', event.target.value)} className={inputClass}>
            <option value="">Pilih jurusan</option>
            {PROGRAM_KEAHLIAN_OPTIONS.map((option) => <option key={option} value={option}>{option}</option>)}
          </select>
          {errors.programKeahlian && <p className="mt-1 text-xs text-primary-700">{errors.programKeahlian}</p>}
        </div>
        {isPelajar ? (
          <div>
            <label htmlFor="hof-kelas" className={labelClass}>Kelas saat ini *</label>
            <input id="hof-kelas" value={form.kelas || ''} onChange={(event) => update('kelas', event.target.value)} className={inputClass} placeholder="X PPLG 1" />
            {errors.kelas && <p className="mt-1 text-xs text-primary-700">{errors.kelas}</p>}
          </div>
        ) : (
          <div>
            <label htmlFor="hof-tahun" className={labelClass}>Tahun lulus *</label>
            <input id="hof-tahun" type="number" min="1950" max="2100" value={form.tahunLulus} onChange={(event) => update('tahunLulus', event.target.value)} className={inputClass} placeholder="2020" />
            {errors.tahunLulus && <p className="mt-1 text-xs text-primary-700">{errors.tahunLulus}</p>}
          </div>
        )}
        <div>
          <label htmlFor="hof-urutan" className={labelClass}>Urutan tampil *</label>
          <input id="hof-urutan" type="number" min="0" value={form.urutan} onChange={(event) => update('urutan', event.target.value)} className={inputClass} aria-describedby="hof-urutan-help" aria-invalid={Boolean(errors.urutan)} />
          <p id="hof-urutan-help" className={`mt-1 text-[11px] ${errors.urutan ? 'text-primary-700' : 'text-dark-500'}`}>
            {errors.urutan || (availableOrders.length ? `Nomor tersedia: ${availableOrders.join(', ')}.` : 'Setiap nomor hanya untuk satu profil.')}
          </p>
        </div>
      </div>

      {isPelajar ? (
        <>
          <div>
            <label htmlFor="hof-prestasi" className={labelClass}>Prestasi atau pencapaian</label>
            <textarea id="hof-prestasi" value={form.prestasi || ''} onChange={(event) => update('prestasi', event.target.value)} rows={2} className={inputClass} placeholder="Juara 1 LKS Web Technology tingkat provinsi" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="hof-aktivitas" className={labelClass}>Aktivitas/peran saat ini (opsional)</label>
              <input id="hof-aktivitas" value={form.aktivitasSekarang || ''} onChange={(event) => update('aktivitasSekarang', event.target.value)} className={inputClass} placeholder="Ketua tim robotik" />
            </div>
            <div>
              <label htmlFor="hof-instansi" className={labelClass}>Organisasi/instansi (opsional)</label>
              <input id="hof-instansi" value={form.namaInstansi || ''} onChange={(event) => update('namaInstansi', event.target.value)} className={inputClass} placeholder="SMK Telkom Purwokerto" />
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="hof-jabatan" className={labelClass}>Jabatan/profesi saat ini</label>
              <input id="hof-jabatan" value={form.jabatanSekarang || ''} onChange={(event) => update('jabatanSekarang', event.target.value)} className={inputClass} placeholder="Software Engineer" />
            </div>
            <div>
              <label htmlFor="hof-instansi" className={labelClass}>Perusahaan/universitas/instansi</label>
              <input id="hof-instansi" value={form.namaInstansi || ''} onChange={(event) => update('namaInstansi', event.target.value)} className={inputClass} placeholder="PT Telkom Indonesia" />
            </div>
          </div>
          <div>
            <label htmlFor="hof-linkedin" className={labelClass}>URL LinkedIn (opsional)</label>
            <input id="hof-linkedin" type="url" value={form.linkedinUrl || ''} onChange={(event) => update('linkedinUrl', event.target.value)} className={inputClass} placeholder="https://www.linkedin.com/in/..." />
            {errors.linkedinUrl && <p className="mt-1 text-xs text-primary-700">{errors.linkedinUrl}</p>}
          </div>
        </>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <ImageUploadField label={isPelajar ? 'Foto profil' : 'Foto alumni'} value={form.fotoUrl} file={fotoFile} onUrlChange={(value) => update('fotoUrl', value)} onFileChange={setFotoFile} onValidityChange={() => {}} disabled={submitting} coverAspect={1} />
        <SimpleImageField label="Logo instansi/organisasi" value={form.logoInstansiUrl} file={logoFile} onUrlChange={(value) => update('logoInstansiUrl', value)} onFileChange={setLogoFile} disabled={submitting} previewClassName="max-h-20" />
      </div>

      <div>
        <label htmlFor="hof-deskripsi" className={labelClass}>{isPelajar ? 'Deskripsi atau cerita pelajar' : 'Deskripsi atau perjalanan karier alumni'}</label>
        <RichTextEditor id="hof-deskripsi" value={form.deskripsi || ''} onChange={(event) => update('deskripsi', event.target.value)} disabled={submitting} />
        {richTextToPlain(form.deskripsi || '').length === 0 && <p className="mt-1 text-[11px] text-dark-500">Opsional.</p>}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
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
          {submitting ? 'Menyimpan...' : 'Simpan Profil'}
        </button>
      </div>
    </form>
  );
};

export default HallOfFameForm;