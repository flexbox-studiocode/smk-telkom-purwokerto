import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

// Modal admin ringan untuk Hall of Fame, Project Showcase, dan halaman lain.
// Klik latar menutup; Escape juga menutup. Scroll halaman belakang dikunci
// selama modal terbuka agar carousel/preview tidak menggeser konten di baliknya.
const AdminModal = ({ title, description, onClose, children, size = 'max-w-2xl' }) => {
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onCloseRef.current();
    };
    const previousOverflow = document.body.style.overflow;
    document.addEventListener('keydown', handleKeyDown);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-dark-950/50 p-4"
      role="presentation"
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div className={`max-h-[90vh] w-full ${size} overflow-y-auto rounded-2xl bg-white shadow-2xl`} role="dialog" aria-modal="true" aria-labelledby="admin-modal-title">
        <div className="flex items-start justify-between gap-4 border-b border-dark-100 px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <h2 id="admin-modal-title" className="font-heading text-lg font-extrabold text-dark-900">{title}</h2>
            {description && <p className="mt-1 text-xs text-dark-500">{description}</p>}
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-2 text-dark-400 transition-colors hover:bg-dark-50 hover:text-dark-700" aria-label="Tutup modal">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="p-5 sm:p-6">{children}</div>
      </div>
    </div>
  );
};

export default AdminModal;