import { useCallback, useEffect, useState } from 'react';
import { BarChart3, Clock3, MessageSquare, RefreshCw, TriangleAlert } from 'lucide-react';
import PageHeader from '../../../../components/dashboard/PageHeader';
import { getAnalyticsSummary } from '../../../../services/nexaAnalyticsService';
import { apiErrorMessage } from '../../../../utils/apiError';

const metric = (value) => new Intl.NumberFormat('id-ID').format(value || 0);
export default function NexaAnalyticsPage() {
  const [data, setData] = useState(null); const [error, setError] = useState('');
  const load = useCallback(async () => { setError(''); try { setData(await getAnalyticsSummary()); } catch (err) { setError(apiErrorMessage(err, 'Analitik NEXA gagal dimuat.')); } }, []);
  useEffect(() => { load(); }, [load]);
  const summary = data?.summary ?? {}; const max = Math.max(...(data?.series?.map((x) => x.total) || [1]), 1);
  const cards = [[MessageSquare, 'Total permintaan', metric(summary.totalRequests)], [BarChart3, 'Percakapan', metric(summary.conversations)], [Clock3, 'Latensi rata-rata', summary.averageLatencyMs ? `${metric(summary.averageLatencyMs)} ms` : '—'], [TriangleAlert, 'Kegagalan', metric(summary.failedRequests)]];
  return <section className="px-4 py-6 sm:px-6 lg:px-8"><PageHeader judul="Analitik Penggunaan AI" breadcrumb={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Manajemen AI NEXA' }, { label: 'Analitik' }]} aksi={<button onClick={load} className="inline-flex items-center gap-2 rounded-xl border border-dark-200 px-3 py-2 text-sm font-bold"><RefreshCw className="h-4 w-4" />Muat ulang</button>} />{error && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{cards.map(([Icon, label, value]) => <article key={label} className="rounded-2xl border border-dark-100 bg-white p-4"><Icon className="mb-3 h-5 w-5 text-primary" /><p className="text-sm text-dark-500">{label}</p><p className="mt-1 text-2xl font-extrabold text-dark-900">{value}</p></article>)}</div>
    <div className="mt-6 rounded-2xl border border-dark-100 bg-white p-5"><h2 className="font-heading text-lg font-extrabold text-dark-900">Permintaan harian</h2><div className="mt-5 flex h-52 items-end gap-1">{data?.series?.map((row) => <div key={row.day} title={`${row.day}: ${row.total}`} className="flex h-full flex-1 items-end"><div className="w-full rounded-t bg-primary/80" style={{ height: `${Math.max(2, (row.total / max) * 100)}%` }} /></div>)}</div><div className="mt-2 flex justify-between text-xs text-dark-500"><span>{data?.series?.[0]?.day || '—'}</span><span>{data?.series?.at(-1)?.day || '—'}</span></div></div>
    <div className="mt-6 grid gap-6 lg:grid-cols-2"><section className="rounded-2xl border border-dark-100 bg-white p-5"><h2 className="font-heading font-extrabold">Topik pertanyaan</h2><ul className="mt-3 space-y-2 text-sm">{data?.topics?.map((x) => <li key={x.topic} className="flex justify-between border-b border-dark-100 py-2"><span>{x.topic}</span><b>{metric(x.count)}</b></li>) || <li>Belum ada data.</li>}</ul></section><section className="rounded-2xl border border-dark-100 bg-white p-5"><h2 className="font-heading font-extrabold">Provider dan model</h2><ul className="mt-3 space-y-2 text-sm">{data?.providers?.map((x) => <li key={`${x.provider}-${x.model}`} className="flex justify-between border-b border-dark-100 py-2"><span>{x.provider} · {x.model}</span><b>{metric(x.requests)}</b></li>) || <li>Belum ada data.</li>}</ul></section></div></section>;
}
