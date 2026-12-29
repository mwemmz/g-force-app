// Service catalogue shown to clients. Prices are estimates for display only: the server never trusts a price from the browser.
// "Armed Response" is intentionally not offered in the pilot (out of scope).
export const SERVICES = [
  { id: 'guard', label: 'Guard', desc: 'One or more guards for a set date and time', priceK: 0 },
  { id: 'patrol', label: 'Patrol', desc: 'Regular scheduled perimeter patrols', priceK: 2400 },
  { id: 'cctv', label: 'CCTV Monitoring', desc: 'Remote 24/7 camera surveillance', priceK: 1200 },
  { id: 'access', label: 'Access Control', desc: 'Managed entry and exit gate control', priceK: 900 },
  { id: 'k9', label: 'K9 Unit', desc: 'Dog unit patrol for large properties', priceK: 3500 },
  { id: 'vip', label: 'VIP Protection', desc: 'Personal protection officer', priceK: 6000 },
] as const;
export type ServiceId = (typeof SERVICES)[number]['id'];
export const serviceLabel = (id: string) => SERVICES.find((s) => s.id === id)?.label ?? id;
