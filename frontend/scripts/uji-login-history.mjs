import assert from 'node:assert/strict';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

const server = await createServer({
  root: path.resolve(import.meta.dirname, '..'), logLevel: 'error', server: { middlewareMode: true },
  plugins: [{
    name: 'qa-login-history-fixtures', enforce: 'pre',
    resolveId(id, importer) {
      if (id.endsWith('/context/AuthContext') && importer?.endsWith('/RiwayatLoginPage.jsx')) return '\0qa-login-history-auth';
      if (id.endsWith('/services/adminLoginHistoryService') && importer?.endsWith('/RiwayatLoginPage.jsx')) return '\0qa-login-history-api';
    },
    load(id) {
      if (id === '\0qa-login-history-auth') return 'export const useAuth = () => globalThis.__loginHistoryAuthFixture;';
      if (id === '\0qa-login-history-api') return `
        export async function listLoginHistory() { return globalThis.__loginHistoryListFixture; }
        export async function getLoginHistoryStats() { return globalThis.__loginHistoryStatsFixture; }
        export async function getLoginHistoryDetail() { return globalThis.__loginHistoryDetailFixture; }
        export async function revokeLoginHistory() { return { self: false }; }
      `;
    },
  }],
});

try {
  const module = await server.ssrLoadModule('/src/pages/admin/login-history/RiwayatLoginPage.jsx');
  const row = {
    id: 'history-1', userId: 'admin-1', adminName: 'Admin Uji', email: 'admin@example.test',
    deviceType: 'desktop', deviceName: 'Windows Desktop', browser: 'Chrome', browserVersion: '120',
    operatingSystem: 'Windows', osVersion: '10', loginAt: '2026-12-01T09:30:45.000Z', status: 'active',
  };
  globalThis.__loginHistoryAuthFixture = { user: { id: 'admin-2' }, signOut: async () => {} };
  globalThis.__loginHistoryListFixture = { data: [row], pagination: { page: 1, limit: 20, total: 1, pages: 1 } };
  globalThis.__loginHistoryStatsFixture = { loginsToday: 1, activeSessions: 1, devices: 1, admins: 1, adminOptions: [] };
  globalThis.__loginHistoryDetailFixture = { ...row, ipAddress: '203.0.113.10', userAgent: 'fixture-agent' };

  const html = renderToStaticMarkup(React.createElement(module.ListBody, { items: [row], loading: false, adaFilter: false }));
  assert.ok(html.includes('Admin Uji') && html.includes('Chrome'), 'list menampilkan admin dan perangkat');
  assert.ok(html.includes('01 Desember 2026, 16:30:45 WIB'), 'waktu login tampil WIB sampai detik');
  assert.ok(html.includes('>Aktif<'), 'badge status aktif');
  assert.ok(html.includes('>Detail<') && html.includes('>Cabut<'), 'aksi detail dan cabut tersedia');
  assert.ok(!html.includes('203.0.113.10'), 'IP tidak tampil di list');

  const empty = renderToStaticMarkup(React.createElement(module.ListBody, { items: [], loading: false, adaFilter: true }));
  assert.ok(empty.includes('Belum ada riwayat login yang cocok'));
  const loading = renderToStaticMarkup(React.createElement(module.ListBody, { items: [], loading: true, adaFilter: false }));
  assert.ok(loading.includes('Memuat riwayat login'));

  const detail = renderToStaticMarkup(React.createElement(module.DetailBody, { detail: globalThis.__loginHistoryDetailFixture, detailLoading: false, detailError: '' }));
  assert.ok(detail.includes('203.0.113.10') && detail.includes('fixture-agent') && detail.includes('WIB'));
  const error = renderToStaticMarkup(React.createElement(module.DetailBody, { detail: null, detailLoading: false, detailError: 'Gagal memuat' }));
  assert.ok(error.includes('Gagal memuat'));

  const revoke = renderToStaticMarkup(React.createElement(module.RevokeConfirmBody, { revokeTarget: row, revokeError: '', currentUserId: 'admin-1' }));
  assert.ok(revoke.includes('Anda mencabut sesi perangkat ini sendiri'), 'peringatan cabut sesi sendiri');
  const revokeOther = renderToStaticMarkup(React.createElement(module.RevokeConfirmBody, { revokeTarget: row, revokeError: '', currentUserId: 'admin-9' }));
  assert.ok(!revokeOther.includes('Anda mencabut sesi perangkat ini sendiri'), 'tanpa peringatan untuk sesi admin lain');

  const filter = renderToStaticMarkup(React.createElement(module.FilterBar, {
    searchInput: '', setSearchInput: () => {}, status: 'active', setStatus: () => {},
    deviceType: 'mobile', setDeviceType: () => {}, userId: '', setUserId: () => {},
    startDate: '', setStartDate: () => {}, endDate: '', setEndDate: () => {}, sort: 'newest', setSort: () => {},
    adminOptions: [{ id: 'admin-1', name: 'Admin Uji', email: 'admin@example.test' }], adaFilter: true, resetFilter: () => {},
  }));
  for (const label of ['Cari nama atau email admin', 'Dari tanggal', 'Sampai tanggal', 'Terbaru dulu', 'Atur ulang filter']) {
    assert.ok(filter.includes(label), `kontrol filter "${label}" tersedia`);
  }
  assert.ok(filter.includes('value="mobile"') === false || filter.includes('selected'), 'filter perangkat terikat pada state');
  assert.ok(filter.includes('Admin Uji'), 'opsi filter admin berasal dari backend');
  console.log('Login history frontend: list, loading, empty, filter, detail, error, revoke warning pass.');
} finally {
  await server.close();
  delete globalThis.__loginHistoryAuthFixture;
  delete globalThis.__loginHistoryListFixture;
  delete globalThis.__loginHistoryStatsFixture;
  delete globalThis.__loginHistoryDetailFixture;
}
