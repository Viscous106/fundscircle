import type { Metadata } from "next";
import { NewCircleForm } from "@/components/NewCircleForm";

export const metadata: Metadata = { title: "Start a circle · fundsCircle" };

export default function NewCirclePage() {
  return <NewCircleForm />;
}
