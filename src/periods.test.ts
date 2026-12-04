import { it, expect } from "vitest";
import { presetRange, previousRange, validRange } from "./periods";
it("current month stops today; previous month and rolling window handle year boundaries", () => {
  expect(presetRange("month", "2026-01-12")).toEqual({
    from: "2026-01-01",
    to: "2026-01-12",
  });
  expect(presetRange("previous-month", "2026-01-12")).toEqual({
    from: "2025-12-01",
    to: "2025-12-31",
  });
  expect(presetRange("last30", "2026-01-12")).toEqual({
    from: "2025-12-14",
    to: "2026-01-12",
  });
});
it("calendar comparisons distinguish partial/full months and leap years", () => {
  expect(previousRange({ from: "2024-03-01", to: "2024-03-31" })).toEqual({
    from: "2024-02-01",
    to: "2024-02-29",
  });
  expect(previousRange({ from: "2025-03-01", to: "2025-03-12" })).toEqual({
    from: "2025-02-01",
    to: "2025-02-12",
  });
  expect(
    previousRange({ from: "2025-03-01", to: "2025-03-30" }, false),
  ).toEqual({ from: "2025-01-30", to: "2025-02-28" });
});
it("custom equal-duration comparison and invalid ranges", () => {
  expect(
    previousRange({ from: "2025-02-10", to: "2025-02-12" }, false),
  ).toEqual({ from: "2025-02-07", to: "2025-02-09" });
  expect(validRange({ from: "2025-02-30", to: "2025-03-01" })).toBe(false);
  expect(validRange({ from: "2025-03-10", to: "2025-03-01" })).toBe(false);
});

it("selects complete months and crosses year boundaries safely", async () => {
  const { calendarMonthRange } = await import("./periods");
  expect(calendarMonthRange("2024-02")).toEqual({
    from: "2024-02-01",
    to: "2024-02-29",
  });
  expect(calendarMonthRange("2025-01", -1)).toEqual({
    from: "2024-12-01",
    to: "2024-12-31",
  });
  expect(calendarMonthRange("2025-12", 1)).toEqual({
    from: "2026-01-01",
    to: "2026-01-31",
  });
  expect(() => calendarMonthRange("2025-13")).toThrow();
});

it("current year is January first through today, including leap years", () => {
  expect(presetRange("year", "2026-03-15")).toEqual({
    from: "2026-01-01",
    to: "2026-03-15",
  });
  expect(presetRange("year", "2024-02-29")).toEqual({
    from: "2024-01-01",
    to: "2024-02-29",
  });
  expect(presetRange("year", "2026-01-01")).toEqual({
    from: "2026-01-01",
    to: "2026-01-01",
  });
});
