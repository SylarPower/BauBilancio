import { today } from "./model";
export type Range = { from: string; to: string };
const iso = (d: Date) => d.toISOString().slice(0, 10);
export function shiftDate(day: string, n: number) {
  const d = new Date(day + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return iso(d);
}
export function presetRange(preset: string, at = today()): Range {
  if (preset === "year") return { from: at.slice(0, 4) + "-01-01", to: at };
  const first = at.slice(0, 7) + "-01";
  if (preset === "previous-month") {
    const end = shiftDate(first, -1);
    return { from: end.slice(0, 7) + "-01", to: end };
  }
  if (preset === "last30") return { from: shiftDate(at, -29), to: at };
  return { from: first, to: at };
}
export function validRange(r: Range) {
  return (
    [r.from, r.to].every(
      (v) =>
        /^\d{4}-\d{2}-\d{2}$/.test(v) &&
        !Number.isNaN(Date.parse(v)) &&
        new Date(v).toISOString().slice(0, 10) === v,
    ) && r.from <= r.to
  );
}
export function previousRange(r: Range, calendar = true): Range {
  if (!validRange(r)) return r;
  const first = r.from.slice(0, 7) + "-01",
    end = shiftDate(first, -1);
  if (calendar && r.from === first && r.from.slice(0, 7) === r.to.slice(0, 7)) {
    const full = shiftDate(r.to, 1).endsWith("-01");
    return {
      from: end.slice(0, 7) + "-01",
      to: full
        ? end
        : end.slice(0, 7) +
          "-" +
          String(
            Math.min(Number(r.to.slice(8)), Number(end.slice(8))),
          ).padStart(2, "0"),
    };
  }
  const days =
    Math.round((Date.parse(r.to) - Date.parse(r.from)) / 86400000) + 1;
  return { from: shiftDate(r.from, -days), to: shiftDate(r.from, -1) };
}

/** Complete calendar month, UTC-based to avoid local daylight-saving shifts. */
export function calendarMonthRange(month: string, offset = 0): Range {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw Error("Mese non valido");
  const start = new Date(month + "-01T12:00:00Z");
  start.setUTCMonth(start.getUTCMonth() + offset);
  const end = new Date(start);
  end.setUTCMonth(end.getUTCMonth() + 1);
  end.setUTCDate(0);
  return { from: iso(start), to: iso(end) };
}
