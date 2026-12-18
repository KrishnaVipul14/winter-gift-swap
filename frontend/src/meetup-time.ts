const campusZone = 'Asia/Kolkata';
const campusOffset = '+05:30';
const formatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: campusZone, weekday: 'short', day: 'numeric', month: 'short',
  year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true,
});
const inputFormatter = new Intl.DateTimeFormat('sv-SE', {
  timeZone: campusZone, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

export const displayMeetupTime = (date: string) => formatter.format(new Date(date)) + ' IST';
export const meetupTimeInput = (date: Date) => inputFormatter.format(date).replace(' ', 'T');
export const earliestMeetupTime = () => meetupTimeInput(new Date());

export function verifiedMeetupTime(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const date = new Date(value + campusOffset);
  if (!Number.isFinite(date.getTime()) || date.getTime() <= Date.now() || inputFormatter.format(date).replace(' ', 'T') !== value) return null;
  return date.toISOString();
}
