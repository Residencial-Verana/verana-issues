const ZONE = "America/Guatemala";
/** Guatemala has no daylight saving time: always UTC-6. */
const UTC_OFFSET_HOURS = -6;

const short = new Intl.DateTimeFormat("es-GT", { timeZone: ZONE, day: "numeric", month: "short" });
const shortWithTime = new Intl.DateTimeFormat("es-GT", {
  timeZone: ZONE,
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});
const long = new Intl.DateTimeFormat("es-GT", {
  timeZone: ZONE,
  weekday: "long",
  day: "numeric",
  month: "long",
  hour: "numeric",
  minute: "2-digit",
});

/** A time never breaks across lines: "8:00 p. m." keeps its spaces together. */
const keepTime = (text: string) => text.replace(/(\d)[\s\u202f]+([ap])\.\s+m\./g, "$1\u00a0$2.\u00a0m.");

/** "8 dic" */
export const formatDay = (date: string | Date) => short.format(new Date(date));
/** "8 dic, 6:12 p. m." */
export const formatWhen = (date: string | Date) => keepTime(shortWithTime.format(new Date(date)));
/** "viernes, 11 de diciembre, 8:00 p. m." */
export const formatLong = (date: string | Date) => keepTime(long.format(new Date(date)));

/**
 * The poll calendar if the junta publishes now, as publish_poll() computes it:
 * comments until 8:00 p. m. two days later (Guatemala time), then 3 days of voting.
 */
export function pollSchedule(now: Date) {
  const local = new Date(now.getTime() + UTC_OFFSET_HOURS * 3_600_000);
  const commentsClose = new Date(
    Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + 2, 20 - UTC_OFFSET_HOURS),
  );
  const votingClose = new Date(commentsClose.getTime() + 3 * 24 * 3_600_000);
  return { commentsClose, votingClose };
}
