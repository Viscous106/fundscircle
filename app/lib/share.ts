import { formatTokens } from "@/lib/circle";

type Shareable = { contribution: bigint; maxMembers: number; memberCount: number };

/** The text a member forwards to their group. It ends with the link so chat apps can show a preview. */
export function inviteMessage(circle: Shareable, url: string): string {
  const left = circle.maxMembers - circle.memberCount;
  return `Join my savings circle on fundsCircle: ${formatTokens(circle.contribution)} tokens each round, ${circle.maxMembers} people, ${left} ${left === 1 ? "seat" : "seats"} left. ${url}`;
}

export const whatsappLink = (message: string) => `https://wa.me/?text=${encodeURIComponent(message)}`;

export const telegramLink = (url: string, text: string) =>
  `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
