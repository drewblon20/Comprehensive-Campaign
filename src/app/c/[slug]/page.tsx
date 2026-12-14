import { notFound } from "next/navigation";

// The public campaign page was retired. The podcast feed at /c/[slug]/podcast.xml stays.
export default function RetiredCampaignPage() {
  notFound();
}
