import { redirect } from "next/navigation";

/** Sector news moved to the Feed. */
export default async function SectorNews({ searchParams }: { searchParams: Promise<{ topic?: string }> }) {
  const { topic } = await searchParams;
  redirect(`/feed?tab=news${topic ? `&topic=${encodeURIComponent(topic)}` : ""}`);
}
