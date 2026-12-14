export type IcalEvent = { uid: string; start: string; end: string; summary: string };

const toISO = (v: string) => `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}`;

export function parseIcal(text: string): IcalEvent[] {
  const lines = text.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '').split(/\r?\n/);
  const events: IcalEvent[] = [];
  let cur: Record<string, string> | null = null;
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') cur = {};
    else if (line === 'END:VEVENT' && cur) {
      if (cur.DTSTART && cur.DTEND) {
        events.push({
          uid: cur.UID || `${cur.DTSTART}-${cur.DTEND}`,
          start: toISO(cur.DTSTART),
          end: toISO(cur.DTEND),
          summary: cur.SUMMARY || 'Channel booking',
        });
      }
      cur = null;
    } else if (cur) {
      const i = line.indexOf(':');
      if (i > 0) cur[line.slice(0, i).split(';')[0]] = line.slice(i + 1).trim();
    }
  }
  return events;
}

const compact = (iso: string) => iso.replaceAll('-', '');

export function buildIcal(name: string, events: IcalEvent[]) {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const body = events.map((e) => [
    'BEGIN:VEVENT', `UID:${e.uid}`, `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${compact(e.start)}`, `DTEND;VALUE=DATE:${compact(e.end)}`,
    `SUMMARY:${e.summary}`, 'END:VEVENT',
  ].join('\r\n'));
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Wanderdesk//EN', 'CALSCALE:GREGORIAN',
    `X-WR-CALNAME:${name}`, ...body, 'END:VCALENDAR'].join('\r\n');
}
