import Link from "next/link";
import { Logo } from "@/components/Logo";
import { GuidePlayer } from "@/components/GuidePlayer";
import { GUIDE_CHAPTERS, GUIDE_TOTAL } from "@/lib/guide";

export const metadata = { title: "The complete guide", description: "A full walkthrough of The Comprehensive Campaign: every area, when to use it, and the best way to use it for your role." };

export default function GuidePage() {
  return (
    <>
      <header className="top pubhero">
        <div className="wrap">
          <div className="hrow" style={{ alignItems: "center" }}>
            <Link href="/"><Logo light size={28} /></Link>
            <div className="who"><Link href="/login">Log in</Link><Link href="/#pilot" className="btn sm hot">Become a founding partner</Link></div>
          </div>
          <h1 className="pubtitle" style={{ maxWidth: "22ch" }}>The complete guide</h1>
          <p className="publede">Every part of the platform, when to use it, and how to get the most from it for your role{GUIDE_TOTAL ? `, in ${Math.round(GUIDE_TOTAL / 60)} minutes` : ""}. Jump to any chapter, or start with the path for your role.</p>
        </div>
      </header>
      <main className="band"><div className="wrap"><GuidePlayer chapters={GUIDE_CHAPTERS} total={GUIDE_TOTAL} /></div></main>
    </>
  );
}
