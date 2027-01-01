import 'server-only';
import { z } from 'zod';
import { isPushEndpoint } from './push';

// Every request body is parsed once with a strict schema: wrong types and unknown keys are rejected.
const COMMON_PASSWORDS = new Set([
  'password1234', 'passw0rd1234', 'qwerty123456', '123456789012', 'letmein12345', 'welcome12345',
  'administrator', 'gforce123456', 'g-force123456', 'iloveyou1234', 'changeme1234',
]);

export const email = z.string().trim().toLowerCase().email().max(254);
export const phone = z
  .string()
  .trim()
  .transform((s) => s.replace(/[\s()-]/g, ''))
  .refine((s) => /^\+?[0-9]{9,15}$/.test(s), 'Enter a valid phone number');
export const password = z
  .string()
  .min(12, 'Use at least 12 characters')
  .max(128)
  .refine((p) => !COMMON_PASSWORDS.has(p.toLowerCase()), 'That password is too common');
export const uuid = z.string().uuid();

export const loginBody = z.object({ email, password: z.string().min(1).max(128) }).strict();
export const mfaVerifyBody = z
  .object({ code: z.string().trim().min(6).max(24) })
  .strict();
export const mfaEnableBody = z.object({ code: z.string().trim().regex(/^\d{6}$/) }).strict();
export const changePasswordBody = z.object({ currentPassword: z.string().min(1).max(128), newPassword: password }).strict();

export const registerBody = z
  .object({
    fullName: z.string().trim().min(2).max(120),
    email,
    phone,
    password,
    clientType: z.enum(['individual', 'corporate']),
    companyName: z.string().trim().min(2).max(120).optional(),
    consent: z.literal(true, { message: 'Consent is required to create an account' }),
  })
  .strict()
  .refine((b) => b.clientType !== 'corporate' || !!b.companyName, { message: 'Company name is required', path: ['companyName'] });

export const SERVICE_IDS = ['guard', 'patrol', 'cctv', 'access', 'k9', 'vip'] as const;
export const bookingCreateBody = z
  .object({
    services: z.array(z.enum(SERVICE_IDS)).min(1).max(5).refine((a) => new Set(a).size === a.length, 'Duplicate services'),
    siteName: z.string().trim().min(2).max(120),
    siteAddress: z.string().trim().min(5).max(240),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Enter a start time').optional(),
    durationHours: z.number().int().min(1, 'At least 1 hour').max(720, 'No more than 30 days').optional(),
    guardsRequested: z.number().int().min(1).max(50),
    notes: z.string().trim().max(1000).optional(),
    siteLat: z.number().min(-90).max(90).optional(),
    siteLng: z.number().min(-180).max(180).optional(),
  })
  .strict()
  .superRefine((b, c) => {
    const bad = (path: string, message: string) => c.addIssue({ code: z.ZodIssueCode.custom, path: [path], message });
    if (Number.isNaN(Date.parse(b.startDate)) || !new Date(b.startDate).toISOString().startsWith(b.startDate)) return bad('startDate', 'Not a real date');
    if (b.services.includes('guard')) {
      // A guard booking is a date, a start time and a length. The server works out the end date.
      if (b.services.length > 1) bad('services', 'Book guards on their own, not together with other services');
      if (!b.startTime) bad('startTime', 'Enter a start time');
      if (!b.durationHours) bad('durationHours', 'Enter how long you need the guards');
      if (b.endDate) bad('endDate', 'Not used for a guard booking');
      // Times are Lusaka time (UTC+2, no daylight saving).
      if (b.startTime && Date.parse(`${b.startDate}T${b.startTime}:00+02:00`) < Date.now() - 3600_000) bad('startDate', 'That start time has already passed');
    } else {
      if (!b.endDate) bad('endDate', 'Enter an end date');
      else if (b.endDate < b.startDate) bad('endDate', 'End date must be on or after the start date');
      if (b.startTime || b.durationHours) bad('startTime', 'Start time and duration are only for guard bookings');
    }
  })
  .refine((b) => (b.siteLat === undefined) === (b.siteLng === undefined), { message: 'Send both coordinates or neither', path: ['siteLat'] });

export const bookingTransitionBody = z
  .object({
    action: z.enum(['confirm', 'assign', 'start', 'complete', 'cancel']),
    guardId: uuid.optional(),
    guardIds: z.array(uuid).min(1).max(50).optional(),
  })
  .strict();

export const guardLocationBody = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  accuracy: z.number().min(0).max(100_000).optional(),
}).strict();

export const alertCreateBody = z
  .object({
    type: z.enum(['panic', 'intruder', 'fire', 'medical', 'other', 'backup']),
    addressText: z.string().trim().max(240).optional(),
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional(),
  })
  .strict()
  .refine((b) => (b.lat === undefined) === (b.lng === undefined), 'Send both coordinates or neither');

export const alertLocationBody = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
}).strict();

const spot = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }).strict();
export const guardRouteBody = z.object({ walk: z.boolean().default(false), stops: z.array(spot).max(3).default([]) }).strict();

export const alertTransitionBody = z
  .object({
    action: z.enum(['acknowledge', 'dispatch', 'resolve', 'false_alarm']),
    guardId: uuid.optional(),
    note: z.string().trim().max(500).optional(),
  })
  .strict();

export const GUARD_ROLES = ['patrol', 'access', 'cctv', 'k9', 'supervisor'] as const;
export const guardCreateBody = z
  .object({
    fullName: z.string().trim().min(2).max(120),
    phone,
    role: z.enum(GUARD_ROLES),
    site: z.string().trim().max(120).optional(),
  })
  .strict();
export const guardUpdateBody = z
  .object({
    fullName: z.string().trim().min(2).max(120).optional(),
    phone: phone.optional(),
    role: z.enum(GUARD_ROLES).optional(),
    site: z.string().trim().max(120).nullable().optional(),
    status: z.enum(['active', 'inactive']).optional(),
  })
  .strict()
  .refine((b) => Object.keys(b).length > 0, 'Nothing to update');

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((d) => !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d), 'Not a real date');
const adult = (d: string) => { const t = new Date(); t.setUTCFullYear(t.getUTCFullYear() - 18); return d <= t.toISOString().slice(0, 10) && d >= '1930-01-01'; };
export const guardOnboardBody = z
  .object({
    fullName: z.string().trim().min(2).max(120),
    phone,
    role: z.enum(GUARD_ROLES),
    site: z.string().trim().max(120).optional(),
    nationalId: z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9\/ -]{4,29}$/, 'Check the ID or passport number'),
    email: email.optional(),
    gender: z.enum(['male', 'female']).optional(),
    dateOfBirth: day.refine(adult, 'A guard must be at least 18').optional(),
    homeAddress: z.string().trim().max(240).optional(),
    emergencyName: z.string().trim().min(2).max(120),
    emergencyPhone: phone,
    startDate: day.optional(),
  })
  .strict();

export const staffCreateBody = z
  .object({
    fullName: z.string().trim().min(2).max(120),
    email,
    phone: phone.optional(),
    role: z.enum(['operator', 'supervisor', 'admin', 'guard']),
    guardId: uuid.optional(),
  })
  .strict()
  .refine((b) => (b.role === 'guard') === !!b.guardId, 'Choose the guard record for a guard login');
export const staffUpdateBody = z
  .object({
    status: z.enum(['active', 'disabled']).optional(),
    onCall: z.boolean().optional(),
    resetMfa: z.literal(true).optional(),
    resetPassword: z.literal(true).optional(),
  })
  .strict()
  .refine((b) => Object.keys(b).length > 0, 'Nothing to update');

export const listQuery = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).default(50),
    offset: z.coerce.number().int().min(0).max(10_000).default(0),
    status: z.string().max(20).optional(),
  })
  .strict();
export const reportQuery = z
  .object({
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    format: z.enum(['json', 'csv']).default('json'),
  })
  .strict();

export const supportSendBody = z.object({ body: z.string().trim().min(1, 'Type a message').max(800) }).strict();
export const supportReplyBody = z.object({ body: z.string().trim().min(1).max(2000), close: z.boolean().optional() }).strict();
export const supportListQuery = z.object({ status: z.enum(['open', 'needs_staff', 'answered', 'closed']).optional() }).strict();

export const callStartBody = z.object({ alertId: uuid.optional(), clientId: uuid.optional() }).strict();
export const callSignalBody = z.object({ kind: z.enum(['offer', 'answer', 'ice']), payload: z.string().min(2).max(8000) }).strict();
export const callSignalQuery = z.object({ after: z.coerce.number().int().min(0).max(1_000_000_000).default(0) }).strict();

export const recordingMeta = z
  .object({
    kind: z.enum(['voicemail', 'call', 'shift_note']),
    durationSeconds: z.number().int().min(1).max(7200),
    callId: uuid.optional(),
    shift: z.enum(['start', 'end']).optional(),
    transcript: z.string().trim().max(20000).optional(),
  })
  .strict();
export const transcriptBody = z.object({ transcript: z.string().trim().min(1).max(20000) }).strict();
export const recordingListQuery = z.object({ kind: z.enum(['voicemail', 'call', 'shift_note']).optional(), limit: z.coerce.number().int().min(1).max(100).default(50) }).strict();

// ---- Clients, check-ins, ratings, group chat, notifications ----
export const clientListQuery = z.object({
  type: z.enum(['individual', 'corporate']).optional(),
  q: z.string().trim().max(80).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).max(10_000).default(0),
}).strict();
export const clientNoteBody = z.object({ body: z.string().trim().min(1, 'Write a note').max(1000) }).strict();

export const checkinBody = z.object({
  kind: z.enum(['in', 'out']),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  note: z.string().trim().max(300).optional(),
}).strict();
export const checkinListQuery = z.object({ guardId: uuid.optional(), limit: z.coerce.number().int().min(1).max(200).default(60) }).strict();

export const ratingBody = z.object({
  bookingId: uuid,
  stars: z.number().int().min(1).max(5),
  comment: z.string().trim().max(1000).optional(),
}).strict();
export const ratingListQuery = z.object({
  max: z.coerce.number().int().min(1).max(5).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
}).strict();

export const chatGroupCreateBody = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(300).optional(),
  kind: z.enum(['all_clients', 'all_individual', 'all_corporate', 'special']),
  posting: z.enum(['staff_only', 'everyone']).default('staff_only'),
  memberIds: z.array(uuid).max(500).optional(),
}).strict();
export const chatGroupUpdateBody = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().max(300).nullable().optional(),
  posting: z.enum(['staff_only', 'everyone']).optional(),
  archived: z.boolean().optional(),
  addMembers: z.array(uuid).max(500).optional(),
  removeMembers: z.array(uuid).max(500).optional(),
}).strict().refine((b) => Object.keys(b).length > 0, 'Nothing to update');
export const chatSendBody = z.object({ body: z.string().trim().min(1, 'Type a message').max(2000), pinned: z.boolean().optional() }).strict();
export const chatReadQuery = z.object({ after: z.coerce.number().int().min(0).optional() }).strict();

export const pushSubscribeBody = z.object({
  endpoint: z.string().max(1000).refine(isPushEndpoint, 'This browser\u2019s alert service is not supported.'),
  keys: z.object({ p256dh: z.string().regex(/^[A-Za-z0-9_-]{40,200}$/), auth: z.string().regex(/^[A-Za-z0-9_-]{10,100}$/) }).strict(),
}).strict();
export const pushUnsubscribeBody = z.object({ endpoint: z.string().max(1000) }).strict();
