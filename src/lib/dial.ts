import { toast } from 'sonner';

// On a phone a tel: link dials. On a computer there is no phone app, so show the number and copy it.
export function dial(e: { preventDefault: () => void }, phone: string) {
  const mobile = typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  if (mobile) return;
  e.preventDefault();
  try { void navigator.clipboard?.writeText(phone); } catch { /* copying is a convenience only */ }
  toast(`Dial ${phone} from your phone`, { description: 'The number is copied. Use "Call the control room" to talk in the app.' });
}
