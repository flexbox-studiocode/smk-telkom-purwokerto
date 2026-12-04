import { forbidden } from '../utils/http.js';

// NULL/absent preserves migration policy: legacy admins retain full access.
// Non-empty arrays become an explicit allow-list.
export function requireNexaPermission(permission) {
  return (req, _res, next) => {
    const permissions = req.user?.admin?.nexaPermissions;
    if (permissions == null) return next();
    if (Array.isArray(permissions) && (permissions.includes('*') || permissions.includes(permission))) return next();
    return next(forbidden('Anda tidak memiliki izin untuk aksi NEXA ini.'));
  };
}
