import { forbidden } from '../utils/http.js';

// Admin lama tanpa konfigurasi permission tetap dapat mengelola NEXA agar
// deployment migration tidak memutus dashboard. Setelah `nexa_permissions`
// diisi, hanya permission eksplisit atau wildcard `nexa.*`/`*` yang berlaku.
export const NEXA_PERMISSIONS = Object.freeze({
  CONVERSATIONS_READ: 'nexa.conversations.read',
  CONVERSATIONS_DELETE: 'nexa.conversations.delete',
  ANALYTICS_READ: 'nexa.analytics.read',
  KNOWLEDGE_MANAGE: 'nexa.knowledge.manage',
  LOGS_READ: 'nexa.logs.read',
  LOGS_DELETE: 'nexa.logs.delete',
});

export function hasNexaPermission(user, permission) {
  const configured = user?.admin?.nexaPermissions;
  if (!Array.isArray(configured)) return Boolean(user?.admin);
  return configured.includes('*') || configured.includes('nexa.*') || configured.includes(permission);
}

export const requireNexaPermission = (permission) => (req, _res, next) => {
  if (!hasNexaPermission(req.user, permission)) return next(forbidden('Anda tidak memiliki izin untuk mengakses data NEXA ini.'));
  next();
};
