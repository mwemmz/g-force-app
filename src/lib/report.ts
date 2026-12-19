// Turns a spoken shift note (already written out as text) into a tidy report. Plain rules, no outside service.
export type ShiftReportInput = { guardName: string; site: string | null; shift: 'start' | 'end'; at: Date; transcript: string };

// Words that suggest something a supervisor should look at. A match is a prompt to read the sentence, not a finding.
const FLAG = /\b(incident|intruder|trespass\w*|break[- ]?in|broke(?:n)?|theft|stolen|steal\w*|fire|smoke|injur\w*|hurt|ambulance|police|fight|weapon|gun|knife|suspicious|alarm|missing|damage\w*|leak\w*|power\s?(?:cut|outage)|unsafe|threat\w*|complain\w*)\b/i;

export function tidyTranscript(raw: string): string[] {
  const text = raw.replace(/\s+/g, ' ').replace(/\s+([,.!?;:])/g, '$1').trim();
  if (!text) return [];
  const sentences = (text.match(/[^.!?]+[.!?]*/g) ?? [text]).map((s) => s.trim()).filter(Boolean).map((s) => {
    const cap = s.charAt(0).toUpperCase() + s.slice(1);
    return /[.!?]$/.test(cap) ? cap : cap + '.';
  });
  const paragraphs: string[] = [];
  for (let i = 0; i < sentences.length; i += 3) paragraphs.push(sentences.slice(i, i + 3).join(' '));
  return paragraphs;
}

export function flaggedSentences(raw: string): string[] {
  return tidyTranscript(raw).join(' ').split(/(?<=[.!?])\s+/).filter((s) => FLAG.test(s)).slice(0, 10);
}

const fmt = (d: Date) => d.toLocaleString('en-ZM', { dateStyle: 'full', timeStyle: 'short', timeZone: 'Africa/Lusaka' });

export function formatShiftReport(i: ShiftReportInput): string {
  const body = tidyTranscript(i.transcript);
  const flags = flaggedSentences(i.transcript);
  const lines = [
    `${i.shift === 'start' ? 'Start-of-shift' : 'End-of-shift'} report`,
    '',
    `Guard: ${i.guardName}`,
    `Site: ${i.site ?? 'Not recorded'}`,
    `Recorded: ${fmt(i.at)}`,
    '',
    'Notes',
    ...(body.length ? body.flatMap((p) => [p, '']) : ['No spoken notes were written out.', '']),
  ];
  if (flags.length) lines.push('For the supervisor to check', ...flags.map((f) => `- ${f}`), '');
  lines.push('This report was written from a voice note. Check it against the recording where it matters.');
  return lines.join('\n');
}
