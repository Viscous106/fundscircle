import { CircleDetail } from "@/components/CircleDetail";

export default async function CirclePage({ params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  return <CircleDetail address={address} />;
}
