import { useEffect, useId, useRef, useState } from 'react';
import { Crop, ImagePlus, Upload } from 'lucide-react';
import { IMAGE_ACCEPT, validateImageFile, validateImageUrl } from '../../utils/imageFile';
import ImageCropEditor from './ImageCropEditor';
import ContentImage from '../ContentImage';

// Kolom unggah thumbnail proyek dengan crop + pilihan rasio. Berbeda dari
// SimpleImageField karena thumbnail butuh kontrol rasio (16:9, 4:3, 1:1) dan
// mode Original. Hasil crop benar-benar menjadi berkas gambar baru yang diunggah
// lewat endpoint existing saat form disimpan — bukan sekadar CSS aspect-ratio.
const RATIOS = [
  { label: '16:9', value: 16 / 9 },
  { label: '4:3', value: 4 / 3 },
  { label: '1:1', value: 1 },
];

const ThumbnailCropField = ({ label = 'Thumbnail', value, file, onUrlChange, onFileChange, onValidityChange, disabled }) => {
  const id = useId();
  const input = useRef(null);
  const request = useRef(0);
  const previewRequest = useRef(0);
  const original = useRef(null);
  const [preview, setPreview] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [draft, setDraft] = useState(null);
  const [covering, setCovering] = useState(false);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  useEffect(() => () => { if (draft) URL.revokeObjectURL(draft.src); }, [draft]);

  const chooseFiles = async (files) => {
    if (disabled || !files.length) return;
    const currentRequest = ++request.current;
    setError('');
    setChecking(true);
    onValidityChange(false);
    try {
      if (files.length !== 1) throw new Error('Pilih satu gambar saja.');
      await validateImageFile(files[0]);
      if (currentRequest !== request.current) return;
      setCovering(true);
      setDraft({ file: files[0], src: URL.createObjectURL(files[0]), request: currentRequest });
    } catch (validationError) {
      if (currentRequest === request.current) setError(validationError.message || 'Gambar tidak dapat dibaca. Silakan pilih ulang.');
    } finally {
      if (currentRequest === request.current) setChecking(false);
    }
  };

  const confirmCrop = (croppedFile) => {
    if (!croppedFile) return;
    original.current = draft?.file ?? null;
    previewRequest.current = request.current;
    setPreview(URL.createObjectURL(croppedFile));
    // URL lama tetap dipertahankan sampai unggahan baru berhasil saat simpan.
    onFileChange(croppedFile);
    setDraft(null);
    setCovering(false);
  };

  const cancelNewFile = () => {
    request.current += 1;
    setPreview('');
    setError('');
    original.current = null;
    onFileChange(null);
    onValidityChange(true);
  };

  const clearImage = () => {
    request.current += 1;
    setPreview('');
    setDraft(null);
    setCovering(false);
    original.current = null;
    setChecking(false);
    setError('');
    onFileChange(null);
    onUrlChange('');
    onValidityChange(true);
  };

  const previewSrc = file ? preview : (!validateImageUrl(value) ? value?.trim() : '');
  return (
    <fieldset disabled={disabled} className="min-w-0 space-y-3">
      <legend className="mb-1.5 text-xs font-semibold text-dark-700">{label}</legend>
      <div
        role="group"
        aria-label={`Area unggah ${label.toLowerCase()}`}
        aria-describedby={`${id}-help ${id}-error`}
        onDragOver={(event) => { event.preventDefault(); if (!disabled) { event.dataTransfer.dropEffect = 'copy'; setDragging(true); } }}
        onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false); }}
        onDrop={(event) => { event.preventDefault(); setDragging(false); void chooseFiles(Array.from(event.dataTransfer.files)); }}
        className={`rounded-xl border-2 border-dashed p-4 text-center transition-colors ${dragging ? 'border-primary bg-primary-50' : 'border-dark-200 bg-dark-50'} ${disabled ? 'opacity-60' : ''}`}
      >
        <ImagePlus className="mx-auto h-7 w-7 text-primary" aria-hidden="true" />
        <p className="mt-2 text-xs font-semibold text-dark-700">Tarik dan lepas gambar di sini</p>
        <p id={`${id}-help`} className="mt-1 text-[11px] text-dark-500">PNG, JPG, JPEG, GIF, WebP · Maksimal 5 MB · Rasio default 16:9</p>
        <input ref={input} id={`${id}-file`} type="file" accept={IMAGE_ACCEPT} className="hidden" aria-label={`Pilih berkas ${label.toLowerCase()}`} onChange={(event) => { void chooseFiles(Array.from(event.target.files)); event.target.value = ''; }} />
        <button type="button" onClick={() => input.current.click()} className="mt-3 inline-flex items-center gap-2 rounded-lg border border-dark-200 bg-white px-3 py-2 text-xs font-bold text-dark-700 hover:border-primary hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed">
          <Upload className="h-4 w-4" aria-hidden="true" />Pilih berkas
        </button>
      </div>
      {checking && <p role="status" className="text-xs text-dark-500">Memeriksa gambar...</p>}
      {error && <p id={`${id}-error`} role="alert" className="text-xs text-primary-700">{error}</p>}
      {draft && (
        <div>
          <div role="group" aria-label="Rasio thumbnail" className="mb-3 flex flex-wrap gap-1.5">
            <span className="text-[11px] leading-7 text-dark-500">Rasio:</span>
            {RATIOS.map((ratio) => (
              <button
                key={ratio.label}
                type="button"
                disabled={!covering}
                aria-pressed={covering === ratio.value}
                onClick={() => setCovering(ratio.value)}
                className={`min-h-7 rounded-md border px-2.5 text-[11px] font-semibold transition-colors disabled:opacity-50 ${covering === ratio.value ? 'border-primary bg-primary-50 text-primary' : 'border-dark-200 text-dark-600 hover:border-primary hover:text-primary'}`}
              >{ratio.label}</button>
            ))}
          </div>
          <ImageCropEditor
            key={`${draft.src}-${typeof covering === 'number' ? covering : 'original'}`}
            src={draft.src}
            fileName={draft.file.name}
            originalFile={draft.file}
            coverAspect={typeof covering === 'number' ? covering : 16 / 9}
            allowOriginal
            onCancel={() => {
              request.current += 1;
              setDraft(null);
              setCovering(false);
              setChecking(false);
              setError('');
              onValidityChange(validateImageUrl(value).length === 0);
            }}
            onConfirm={confirmCrop}
          />
        </div>
      )}
      {previewSrc && !draft && (
        <div className="overflow-hidden rounded-xl border border-dark-200 bg-dark-50">
          <ContentImage
            key={previewSrc}
            src={previewSrc}
            alt={`Pratinjau ${label.toLowerCase()}`}
            className="max-h-56 w-full object-contain"
            variant="umum"
            onLoad={() => { setError(''); if (file && !draft && previewRequest.current === request.current) onValidityChange(true); }}
            onError={() => {
              setError('Pratinjau gambar gagal dimuat. URL lama tetap tersimpan; pilih berkas baru atau perbaiki URL gambar.');
              if (file) onValidityChange(false);
            }}
          />
          {file && <p className="break-all border-t border-dark-200 px-3 py-2 text-[11px] text-dark-500">{file.name} · {(file.size / 1024 / 1024).toFixed(2)} MB <button type="button" onClick={cancelNewFile} className="font-semibold text-primary underline underline-offset-2">Batalkan berkas baru</button></p>}
        </div>
      )}
      {file && !draft && <button type="button" disabled={checking} onClick={() => { onValidityChange(false); const source = original.current || file; setCovering(true); setDraft({ file: source, src: URL.createObjectURL(source), request: ++request.current }); }} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-dark-200 px-3 py-2 text-xs font-semibold text-dark-700 hover:border-primary hover:text-primary"><Crop className="h-4 w-4" aria-hidden="true" />Crop ulang</button>}
      {(file || value || error) && <button type="button" onClick={clearImage} className="text-xs font-semibold text-primary underline underline-offset-2">Hapus gambar</button>}
      <details className="text-xs text-dark-500" open={file ? false : undefined}>
        <summary className="cursor-pointer font-semibold">Atau gunakan URL gambar</summary>
        <label htmlFor={`${id}-url`} className="sr-only">URL {label.toLowerCase()}</label>
        <input
          id={`${id}-url`}
          type="url"
          value={value || ''}
          disabled={disabled || Boolean(file) || Boolean(draft)}
          placeholder="https://..."
          onChange={(event) => {
            request.current += 1;
            setChecking(false);
            setError('');
            setCovering(false);
            const urlError = validateImageUrl(event.target.value);
            setError(urlError);
            onUrlChange(event.target.value);
            onValidityChange(!urlError);
          }}
          className="mt-2 w-full rounded-lg border border-dark-200 bg-white px-3 py-2.5 text-sm text-dark-900 outline-none placeholder:text-dark-400 focus:border-primary disabled:opacity-50"
        />
      </details>
    </fieldset>
  );
};

export default ThumbnailCropField;
