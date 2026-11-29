import { describe, expect, it } from "vitest";
import { inviteMessage, telegramLink, whatsappLink } from "@/lib/share";

const T = 1_000_000n;
const url = "https://fundscircle.vercel.app/circle/ABC";
const circle = { contribution: 100n * T, maxMembers: 4, memberCount: 2 };

describe("inviteMessage", () => {
  it("says what the circle is and how many seats are left", () => {
    expect(inviteMessage(circle, url)).toBe(
      `Join my savings circle on fundsCircle: 100 tokens each round, 4 people, 2 seats left. ${url}`,
    );
  });
  it("uses the singular for the last seat", () => {
    expect(inviteMessage({ ...circle, memberCount: 3 }, url)).toContain("1 seat left");
  });
  it("always ends with the link so a chat app can preview it", () => {
    expect(inviteMessage(circle, url).endsWith(url)).toBe(true);
  });
});

describe("share links", () => {
  it("whatsapp link carries the whole message, URL-encoded", () => {
    const link = whatsappLink("Join: a b & c");
    expect(link).toBe("https://wa.me/?text=Join%3A%20a%20b%20%26%20c");
  });
  it("telegram link carries the circle url and the text separately", () => {
    const link = new URL(telegramLink(url, "Join my circle"));
    expect(link.origin + link.pathname).toBe("https://t.me/share/url");
    expect(link.searchParams.get("url")).toBe(url);
    expect(link.searchParams.get("text")).toBe("Join my circle");
  });
});
