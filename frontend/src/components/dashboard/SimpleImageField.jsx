import { useEffect, useId, useRef, useState } from 'react';
import { ImagePlus, Upload } from 'lucide-react';
import { IMAGE_ACCEPT, validateImageFile, validateImageUrl } from '../../utils/imageFile';
import ContentImage from '../ContentImage';

// Kolom unggah satu gambar tanpa crop, dipakai untuk logo instansi dan
// thumbnail proyek. Perilakunya sama dengan ImageUploadField (file ditahan di
// browser sampai form disimpan, URL lama tetap bisa dipakai), tanpa editor crop
// karena logo/thumbnail lebih baik tampil utuh.
const SimpleImageField = ({ label = 'Gambar', value, file, previewClassName = 'max-h-24', onUrlChange, onFileChange, onValidityChange, disabled }) => {
  const id = useId();
  const input = useRef(null);
  const request = useRef(0);
  const [preview, setPreview] = useState('');
  const [error, setError] = useState('');

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const choose = async (files) => {
    if (disabled || !files?.length) return;
    const current = ++request.current;
    setError('');
    try {
      if (files.length !== 1) throw new Error('Pilih satu gambar saja.');
      await validateImageFile(files[0]);
      if (current !== request.current) return;
      setPreview(URL.createObjectURL(files[0]));
      // URL lama sengaja dipertahankan sampai unggahan baru berhasil saat form
      // disimpan. Bila berkas baru dibatalkan, gambar existing tetap tampil.
      onFileChange(files[0]);
      onValidityChange?.(true);
    } catch (validationError) {
      if (current === request.current) {
        setError(validationError.message || 'Gambar tidak dapat dibaca.');
        onValidityChange?.(false);
      }
    }
  };

  const clear = () => {
    request.current += 1;
    setPreview('');
    setError('');
    onFileChange(null);
    onUrlChange('');
    onValidityChange?.(true);
  };

  const previewSrc = file ? preview : (!validateImageUrl(value) ? value?.trim() : '');
  return (
    <fieldset disabled={disabled} className="min-w-0 space-y-2">
      <legend className="mb-1.5 text-xs font-semibold text-dark-700">{label}</legend>
      <div className="rounded-xl border-2 border-dashed border-dark-200 bg-dark-50 p-3 text-center">
        <ImagePlus className="mx-auto h-6 w-6 text-primary" aria-hidden="true" />
        <input ref={input} id={`${id}-file`} type="file" accept={IMAGE_ACCEPT} className="hidden" aria-label={`Pilih berkas ${label.toLowerCase()}`} onChange={(event) => { void choose(Array.from(event.target.files)); event.target.value = ''; }} />
        <button type="button" onClick={() => input.current?.click()} className="mt-2 inline-flex items-center gap-2 rounded-lg border border-dark-200 bg-white px-3 py-2 text-xs font-bold text-dark-700 hover:border-primary hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed">
          <Upload className="h-4 w-4" aria-hidden="true" />Pilih berkas
        </button>
      </div>
      {error && <p role="alert" className="text-xs text-primary-700">{error}</p>}
      {previewSrc && (
        <div className="overflow-hidden rounded-xl border border-dark-200 bg-white p-2">
          <ContentImage
            key={previewSrc}
            src={previewSrc}
            alt={`Pratinjau ${label.toLowerCase()}`}
            className={`mx-auto w-full object-contain ${previewClassName}`}
            onError={() => setError('Pratinjau gambar gagal dimuat. URL lama tetap tersimpan; pilih berkas baru atau perbaiki URL gambar.')}
            onLoad={() => setError('')}
          />
          {file && <p className="mt-1 flex items-center gap-2 border-t border-dark-100 px-1 py-1.5 text-[11px] text-dark-500"><span className="font-semibold">{file.name}</span><button type="button" onClick={() => { setPreview(''); onFileChange(null); onValidityChange?.(true); setError(''); }} className="font-semibold text-primary underline underline-offset-2">Batalkan berkas baru</button></p>}
        </div>
      )}
      {(file || value) && <button type="button" onClick={clear} className="text-xs font-semibold text-primary underline underline-offset-2">Hapus gambar</button>}
      <details className="text-xs text-dark-500">
        <summary className="cursor-pointer font-semibold">Atau gunakan URL gambar</summary>
        <input type="url" value={value || ''} disabled={disabled || Boolean(file)} placeholder="https://..." onChange={(event) => {
          const urlError = validateImageUrl(event.target.value);
          setError(urlError);
          onUrlChange(event.target.value);
          onValidityChange?.(!urlError);
        }} className="mt-2 w-full rounded-lg border border-dark-200 bg-white px-3 py-2.5 text-sm text-dark-900 outline-none placeholder:text-dark-400 focus:border-primary disabled:opacity-50" />
      </details>
    </fieldset>
  );
};

export default SimpleImageField;
