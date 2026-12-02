import { BookOpen, FilePlus2 } from 'lucide-react';
import PageHeader from '../../../../components/dashboard/PageHeader';

export default function NexaKnowledgePage() {
  return (
    <section className="px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        judul="Knowledge Base AI"
        breadcrumb={[
          { label: 'Dashboard', to: '/dashboard' },
          { label: 'Manajemen AI NEXA' },
          { label: 'Knowledge Base AI' },
        ]}
      />
      <div className="rounded-2xl border border-dark-100 bg-white p-6">
        <BookOpen className="mb-3 h-8 w-8 text-primary" aria-hidden="true" />
        <h2 className="text-lg font-extrabold text-dark-900">Knowledge Base belum tersedia</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-dark-600">
          Halaman sudah terpasang, tetapi pengelolaan dokumen dan pencarian RAG belum aktif.
          Jangan unggah dokumen melalui halaman ini dulu.
        </p>
        <p className="mt-4 inline-flex items-center gap-2 rounded-xl bg-primary-50 px-3 py-2 text-sm font-semibold text-primary">
          <FilePlus2 className="h-4 w-4" aria-hidden="true" />
          Integrasi upload dan indexing akan ditambahkan pada tahap Knowledge Base.
        </p>
      </div>
    </section>
  );
}
