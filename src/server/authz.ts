import 'server-only';

export type Role = 'client' | 'operator' | 'supervisor' | 'admin';
export const STAFF_ROLES: Role[] = ['operator', 'supervisor', 'admin'];
export const isStaff = (r: Role) => r !== 'client';

export type Capability =
  | 'booking:create' | 'booking:read_own' | 'booking:read_all' | 'booking:transition' | 'booking:cancel_any'
  | 'alert:create' | 'alert:read_own' | 'alert:read_all' | 'alert:handle'
  | 'guard:read' | 'guard:write'
  | 'ops:read' | 'report:read' | 'report:export'
  | 'audit:read' | 'user:manage'
  | 'support:use' | 'support:handle' | 'call:use';

// Explicit allow-list. A capability that is not listed for a role is denied.
const GRANTS: Record<Role, Capability[]> = {
  client: ['booking:create', 'booking:read_own', 'alert:create', 'alert:read_own', 'support:use', 'call:use'],
  operator: ['booking:read_all', 'booking:transition', 'alert:read_all', 'alert:handle', 'guard:read', 'ops:read', 'report:read', 'support:handle', 'call:use'],
  supervisor: [
    'booking:read_all', 'booking:transition', 'booking:cancel_any', 'alert:read_all', 'alert:handle',
    'guard:read', 'guard:write', 'ops:read', 'report:read', 'report:export', 'support:handle', 'call:use',
  ],
  admin: [
    'booking:read_all', 'booking:transition', 'booking:cancel_any', 'alert:read_all', 'alert:handle',
    'guard:read', 'guard:write', 'ops:read', 'report:read', 'report:export', 'audit:read', 'user:manage', 'support:handle', 'call:use',
  ],
};

export const can = (role: Role, cap: Capability) => GRANTS[role]?.includes(cap) ?? false;
