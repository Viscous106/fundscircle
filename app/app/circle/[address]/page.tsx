import type { Metadata } from "next";
import { CircleDetail } from "@/components/CircleDetail";

type Props = { params: Promise<{ address: string }> };

// No chain read here: the title and description stay generic so link previews are instant and never hit the RPC.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { address } = await params;
  const short = address.length > 9 ? `${address.slice(0, 4)}…${address.slice(-4)}` : address;
  const title = `Circle ${short}`;
  const description = "You've been invited to a savings circle on fundsCircle. Join it, pay each round, and everyone gets the whole pot once.";
  return { title, description, openGraph: { title, description }, twitter: { title, description } };
}

export default async function CirclePage({ params }: Props) {
  const { address } = await params;
  return <CircleDetail address={address} />;
}
