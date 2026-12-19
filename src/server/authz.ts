import 'server-only';

export type Role = 'client' | 'operator' | 'supervisor' | 'admin' | 'guard';
export const STAFF_ROLES: Role[] = ['operator', 'supervisor', 'admin'];
// Control-room staff only. Guards and clients are both ordinary users without staff powers.
export const isStaff = (r: Role) => STAFF_ROLES.includes(r);

export type Capability =
  | 'booking:create' | 'booking:read_own' | 'booking:read_all' | 'booking:transition' | 'booking:cancel_any'
  | 'alert:create' | 'alert:read_own' | 'alert:read_all' | 'alert:handle'
  | 'guard:read' | 'guard:write'
  | 'ops:read' | 'report:read' | 'report:export'
  | 'audit:read' | 'user:manage'
  | 'support:use' | 'support:handle' | 'call:use'
  | 'recording:create' | 'recording:read' | 'recording:delete';

// Explicit allow-list. A capability that is not listed for a role is denied.
const GRANTS: Record<Role, Capability[]> = {
  client: ['booking:create', 'booking:read_own', 'alert:create', 'alert:read_own', 'support:use', 'call:use', 'recording:create'],
  guard: ['recording:create', 'recording:read', 'call:use', 'alert:create', 'alert:read_own'],
  operator: ['booking:read_all', 'booking:transition', 'alert:read_all', 'alert:handle', 'guard:read', 'ops:read', 'report:read', 'support:handle', 'call:use', 'recording:create', 'recording:read'],
  supervisor: [
    'booking:read_all', 'booking:transition', 'booking:cancel_any', 'alert:read_all', 'alert:handle',
    'guard:read', 'guard:write', 'ops:read', 'report:read', 'report:export', 'support:handle', 'call:use', 'recording:create', 'recording:read',
  ],
  admin: [
    'booking:read_all', 'booking:transition', 'booking:cancel_any', 'alert:read_all', 'alert:handle',
    'guard:read', 'guard:write', 'ops:read', 'report:read', 'report:export', 'audit:read', 'user:manage', 'support:handle', 'call:use', 'recording:create', 'recording:read', 'recording:delete',
  ],
};

export const can = (role: Role, cap: Capability) => GRANTS[role]?.includes(cap) ?? false;
