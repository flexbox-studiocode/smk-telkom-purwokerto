import { useCallback, useEffect, useState } from 'react';
import { Eye, LoaderCircle, RefreshCw, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import PageHeader from '../../../../components/dashboard/PageHeader';
import { listConversations } from '../../../../services/nexaConversationService';
import { apiErrorMessage } from '../../../../utils/apiError';

const dateTime = (value) => value ? new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) : '—';

export default function NexaConversationsPage() {
  const [rows, setRows] = useState([]); const [pagination, setPagination] = useState(null);
  const [search, setSearch] = useState(''); const [loading, setLoading] = useState(true); const [error, setError] = useState('');
  const load = useCallback(async (page = 1) => { setLoading(true); setError(''); try { const result = await listConversations({ page, search }); setRows(result.data); setPagination(result.pagination); } catch (err) { setError(apiErrorMessage(err, 'Riwayat percakapan gagal dimuat.')); } finally { setLoading(false); } }, [search]);
  useEffect(() => { load(); }, [load]);
  return <section className="px-4 py-6 sm:px-6 lg:px-8"><PageHeader judul="Riwayat Percakapan NEXA" breadcrumb={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Manajemen AI NEXA' }, { label: 'Riwayat Percakapan' }]} aksi={<button type="button" onClick={() => load(pagination?.page || 1)} className="inline-flex items-center gap-2 rounded-xl border border-dark-200 px-3 py-2 text-sm font-bold text-dark-700"><RefreshCw className="h-4 w-4" />Muat ulang</button>} />
    <p className="mb-4 text-sm text-dark-600">Isi percakapan hanya tersedia untuk admin berizin. Nomor HP disamarkan di daftar.</p>
    <form onSubmit={(e) => { e.preventDefault(); load(); }} className="mb-4 flex gap-2"><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari nama pengguna" className="w-full max-w-sm rounded-xl border border-dark-200 px-3 py-2 text-sm" /><button className="inline-flex items-center gap-2 rounded-xl bg-primary px-3 py-2 text-sm font-bold text-white"><Search className="h-4 w-4" />Cari</button></form>
    {error && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    <div className="overflow-x-auto rounded-2xl border border-dark-100 bg-white"><table className="w-full min-w-[780px] text-left text-sm"><thead className="bg-dark-50 text-xs text-dark-500"><tr><th className="p-3">Pengguna</th><th className="p-3">Kategori</th><th className="p-3">Pesan</th><th className="p-3">Provider</th><th className="p-3">Aktivitas</th><th className="p-3">Aksi</th></tr></thead><tbody>{loading ? <tr><td colSpan="6" className="p-8 text-center"><LoaderCircle className="mx-auto h-5 w-5 animate-spin" /></td></tr> : rows.length ? rows.map((row) => <tr key={row.id} className="border-t border-dark-100"><td className="p-3 font-semibold text-dark-800"><div>{row.fullName}</div><div className="text-xs font-normal text-dark-500">{row.phoneMasked}</div></td><td className="p-3">{row.category}</td><td className="p-3">{row.messageCount}</td><td className="p-3">{row.provider || '—'}</td><td className="p-3">{dateTime(row.lastActivityAt)}</td><td className="p-3"><Link to={`/dashboard/nexa/percakapan/${row.id}`} className="inline-flex items-center gap-1 font-bold text-primary"><Eye className="h-4 w-4" />Detail</Link></td></tr>) : <tr><td colSpan="6" className="p-8 text-center text-dark-500">Belum ada percakapan.</td></tr>}</tbody></table></div>
    {pagination?.pages > 1 && <div className="mt-4 flex gap-2"><button disabled={pagination.page <= 1} onClick={() => load(pagination.page - 1)} className="rounded-lg border px-3 py-2 text-sm disabled:opacity-40">Sebelumnya</button><span className="p-2 text-sm">Halaman {pagination.page} / {pagination.pages}</span><button disabled={pagination.page >= pagination.pages} onClick={() => load(pagination.page + 1)} className="rounded-lg border px-3 py-2 text-sm disabled:opacity-40">Berikutnya</button></div>}</section>;
}
