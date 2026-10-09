import { describe, expect, it } from "vitest";
import { addDays, daysBetween, formatDate, lastEatenLabel, today } from "./dates";

describe("today", () => {
  it("台北 00:30（UTC 16:30）已經是新的一天", () => {
    expect(today(new Date("2026-10-08T16:30:00Z"))).toBe("2026-10-09");
  });

  it("台北 23:59（UTC 15:59）仍是同一天", () => {
    expect(today(new Date("2026-10-08T15:59:00Z"))).toBe("2026-10-08");
  });
});

describe("daysBetween / addDays", () => {
  it("跨月計算", () => {
    expect(daysBetween("2026-09-28", "2026-10-03")).toBe(5);
    expect(addDays("2026-09-28", 5)).toBe("2026-10-03");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
});

describe("lastEatenLabel", () => {
  it("顯示天數", () => {
    expect(lastEatenLabel("2026-09-16", "2026-10-09")).toBe("23 天前吃過");
    expect(lastEatenLabel("2026-10-08", "2026-10-09")).toBe("昨天吃過");
    expect(lastEatenLabel("2026-10-09", "2026-10-09")).toBe("今天吃過");
  });

  it("從未吃過", () => {
    expect(lastEatenLabel(null, "2026-10-09")).toBe("還沒吃過");
  });
});

describe("formatDate", () => {
  it("中文日期", () => {
    expect(formatDate("2026-10-09")).toBe("10/9（週五）");
  });
});
