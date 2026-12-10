import { describe, expect, it } from "vitest";
import { getWebinarCountdown, WEBINAR_END, WEBINAR_START } from "@/lib/webinar-config";

describe("Webinar schedule", () => {
  it("starts on Sunday 27 December 2026 at 8 PM Pakistan time", () => {
    expect(WEBINAR_START).toBe("2026-12-27T20:00:00+05:00");
    expect(new Date(WEBINAR_START).getUTCDay()).toBe(0);
    expect(new Date(WEBINAR_START).toISOString()).toBe("2026-12-27T15:00:00.000Z");
  });
  it("ends at 9 PM Pakistan time", () => {
    expect(WEBINAR_END).toBe("2026-12-27T21:00:00+05:00");
    expect(Date.parse(WEBINAR_END) - Date.parse(WEBINAR_START)).toBe(3600000);
  });
  it("counts down to the new start regardless of visitor timezone", () => {
    expect(getWebinarCountdown(Date.parse("2026-12-24T12:57:56Z"))).toEqual({ days: 3, hours: 2, minutes: 2, seconds: 4, status: "upcoming" });
  });
  it("remains upcoming before the new start time", () => {
    expect(getWebinarCountdown(Date.parse("2026-12-27T14:59:59Z")).status).toBe("upcoming");
  });
  it("shows live during the session and ended only after 9 PM Pakistan time", () => {
    expect(getWebinarCountdown(Date.parse(WEBINAR_START))).toEqual({ days: 0, hours: 0, minutes: 0, seconds: 0, status: "live" });
    expect(getWebinarCountdown(Date.parse("2026-12-27T15:59:59Z")).status).toBe("live");
    expect(getWebinarCountdown(Date.parse(WEBINAR_END))).toEqual({ days: 0, hours: 0, minutes: 0, seconds: 0, status: "ended" });
  });
});
