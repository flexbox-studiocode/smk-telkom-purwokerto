import { useEffect, useRef } from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';

// Toast ringan untuk hasil aksi admin (simpan, publikasi, audit).
// - `type`: 'success' | 'error'. `role` menjadi status untuk sukses dan alert
//   untuk error supaya pembaca layar memakai nada yang tepat.
// - Animasi fade/slide hanya CSS dan otomatis dinonaktifkan saat pengguna
//   memilih prefers-reduced-motion (lihat index.css .status-toast).
// - Tombol tutup selalu ada; durasi default cukup untuk membaca, dan toast
//   tidak pernah menutupi seluruh form.
const StatusToast = ({ toast, onClose, duration = 6000, className = '' }) => {
  const timer = useRef(null);
  useEffect(() => {
    if (!toast) return undefined;
    timer.current = window.setTimeout(() => onClose?.(), duration);
    return () => window.clearTimeout(timer.current);
  }, [toast, duration, onClose]);

  if (!toast) return null;

  const isSuccess = toast.type === 'success' || toast.type === undefined;
  const title = toast.title || (isSuccess ? 'Berhasil' : 'Gagal');
  const message = toast.message || '';

  return (
    <div
      role={isSuccess ? 'status' : 'alert'}
      aria-live={isSuccess ? 'polite' : 'assertive'}
      className={`status-toast flex min-w-0 items-start gap-3 rounded-xl border px-4 py-3 text-sm shadow-card ${isSuccess ? 'border-green-200 bg-green-50 text-green-800' : 'border-primary-200 bg-primary-50 text-primary-800'} ${className}`}
    >
      {isSuccess ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" /> : <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />}
      <div className="min-w-0 flex-1">
        <p className="font-heading text-sm font-extrabold">{title}</p>
        {message && <p className="mt-0.5 break-words text-xs leading-relaxed">{message}</p>}
      </div>
      <button type="button" onClick={onClose} aria-label="Tutup notifikasi" className="-mr-1 rounded-md p-1 transition-colors hover:bg-white/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current">
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
};

export default StatusToast;
