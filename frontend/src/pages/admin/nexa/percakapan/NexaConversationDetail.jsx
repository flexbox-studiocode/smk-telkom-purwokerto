import { useEffect, useState } from 'react';
import { ChevronLeft, LoaderCircle } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import PageHeader from '../../../../components/dashboard/PageHeader';
import { getConversation } from '../../../../services/nexaConversationService';
import { apiErrorMessage } from '../../../../utils/apiError';

export default function NexaConversationDetail() {
  const { id } = useParams(); const [data, setData] = useState(null); const [error, setError] = useState('');
  useEffect(() => { getConversation(id).then(setData).catch((err) => setError(apiErrorMessage(err, 'Detail percakapan gagal dimuat.'))); }, [id]);
  if (error) return <section className="p-6"><p role="alert" className="rounded-xl bg-red-50 p-3 text-red-700">{error}</p></section>;
  if (!data) return <div className="grid min-h-60 place-items-center"><LoaderCircle className="h-6 w-6 animate-spin" /></div>;
  return <section className="px-4 py-6 sm:px-6 lg:px-8"><PageHeader judul="Detail Percakapan NEXA" breadcrumb={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Riwayat Percakapan', to: '/dashboard/nexa/percakapan' }, { label: data.fullName }]} aksi={<Link to="/dashboard/nexa/percakapan" className="inline-flex items-center gap-1 text-sm font-bold text-primary"><ChevronLeft className="h-4 w-4" />Kembali</Link>} />
    <div className="mb-5 rounded-2xl border border-dark-100 bg-white p-4 text-sm"><dl className="grid gap-3 sm:grid-cols-3"><div><dt className="text-dark-500">Pengguna</dt><dd className="font-bold">{data.fullName}</dd></div><div><dt className="text-dark-500">Kategori</dt><dd className="font-bold">{data.category}</dd></div><div><dt className="text-dark-500">Pesan</dt><dd className="font-bold">{data.messageCount}</dd></div></dl></div>
    <div className="space-y-3">{data.messages?.map((message) => <article key={message.id} className={`max-w-3xl rounded-2xl p-4 text-sm ${message.role === 'user' ? 'mr-auto bg-dark-100 text-dark-800' : 'ml-auto bg-primary text-white'}`}><p className="mb-1 text-xs font-bold uppercase opacity-75">{message.role === 'user' ? 'Pengguna' : message.status === 'failed' ? 'Respons gagal' : 'NEXA'}</p><p className="whitespace-pre-wrap">{message.content || message.errorCode || 'Respons tidak tersedia.'}</p></article>)}{!data.messages?.length && <p className="text-sm text-dark-500">Belum ada pesan tersimpan.</p>}</div></section>;
}
