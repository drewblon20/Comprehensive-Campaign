// Jobs board: advancement and nonprofit openings gathered from public job
// feeds once a day. Only the title, employer, location, a short excerpt and
// the link are kept; people apply on the employer's or job board's site.
import { db } from "@/lib/db";
import { parseFeed } from "@/lib/rss";

/**
 * Job feeds read each day: many searches on the boards that publish RSS (checked
 * from production; HigherEdJobs, PND, CASE and AFP don't offer usable feeds).
 * Each search returns the newest matches, so more searches mean more coverage.
 */
export const JOB_SOURCES: { name: string; url: string }[] = [
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=development" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=major+gifts" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=annual+giving" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=planned+giving" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=foundation+relations" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=grants" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=donor+relations" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=stewardship" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=prospect+research" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=development+director" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=chief+development+officer" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=vice+president+development" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=fundraising" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=capital+campaign" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=hospital+foundation" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=healthcare+philanthropy" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=advancement" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=philanthropy+officer" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=database" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=events+development" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=corporate+relations" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=membership" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=development+advancement" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=development+officer" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=alumni+relations" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=gift+planning" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=advancement+services" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=principal+gifts" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=corporate+foundation+relations" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=annual+fund" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=stewardship" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=vice+president+advancement" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=major+gifts" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=prospect+research" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=athletics+development" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=advancement+communications" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=advancement" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=development+officer" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=alumni" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=major+gifts" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=annual+giving" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=planned+giving" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=foundation+relations" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=advancement+services" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=donor+relations" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=vice+president+advancement" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=principal+gifts" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=gift+planning" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=legacy+giving" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=estate" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=director+of+planned+giving" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=prospect+management" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=research+analyst" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=advancement+services" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=advancement+operations" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=gift+processing" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=donor+stewardship" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=donor+engagement" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=institutional+giving" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=corporate+partnerships" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=sponsorship" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=individual+giving" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=leadership+giving" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=direct+response" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=digital+fundraising" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=grant+writer" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=alumni" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=major+gifts+officer" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=senior+development" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=planned+giving" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=legacy" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=donor+relations" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=advancement+operations" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=research+analyst" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=foundation+relations" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=leadership+giving" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=director+of+development" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=chief+advancement+officer" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=executive+director+development" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=young+alumni" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=parent+giving" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=medical+center+development" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=annual+giving" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=principal+gifts" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=gift+planning" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=prospect+research" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=stewardship" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=corporate+relations" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=leadership+giving" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=director+of+development" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=alumni+engagement" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=advancement+operations" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=athletics+development" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=gift+officer" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=development+coordinator" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=development+associate" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=development+manager" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=advancement+associate" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=giving" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=campaign" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=external+relations" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=development+communications" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=fund+development" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=resource+development" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=institutional+advancement" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=university+relations" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=fundraiser" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=gift+officer" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=development+coordinator" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=development+associate" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=development+manager" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=advancement+associate" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=giving" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=campaign" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=external+relations" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=grant" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=development+communications" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=fund+development" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=resource+development" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=institutional+advancement" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=university+relations" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=philanthropy" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=fundraiser" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=development&page=2" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=development&page=3" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=fundraising&page=2" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=fundraising&page=3" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=advancement&page=2" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=advancement&page=3" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=philanthropy&page=2" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=philanthropy&page=3" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=major+gifts&page=2" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=major+gifts&page=3" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=director+of+development&page=2" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=director+of+development&page=3" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=gift+officer&page=2" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=gift+officer&page=3" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=grant&page=2" },
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=grant&page=3" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=gift+officer" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=development+coordinator" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=development+associate" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=development+manager" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=advancement+associate" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=giving" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=campaign" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=external+relations" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=grant" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=development+communications" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=fund+development" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=resource+development" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=institutional+advancement" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=university+relations" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=philanthropy" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=fundraiser" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=development&page=2" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=development&page=3" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=fundraising&page=2" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=fundraising&page=3" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=advancement&page=2" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=advancement&page=3" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=philanthropy&page=2" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=philanthropy&page=3" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=major+gifts&page=2" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=major+gifts&page=3" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=director+of+development&page=2" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=director+of+development&page=3" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=gift+officer&page=2" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=gift+officer&page=3" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=grant&page=2" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=grant&page=3" },
  { name: "AHP Career Center", url: "https://jobs.ahp.org/jobsrss/?keywords=development" },
  { name: "AHP Career Center", url: "https://jobs.ahp.org/jobsrss/?keywords=fundraising" },
  { name: "AHP Career Center", url: "https://jobs.ahp.org/jobsrss/?keywords=philanthropy" },
  { name: "AHP Career Center", url: "https://jobs.ahp.org/jobs/?display=rss&keywords=development" },
  { name: "AFP Career Center", url: "https://careers.afpglobal.org/jobsrss/?keywords=development" },
  { name: "AFP Career Center", url: "https://careers.afpglobal.org/jobsrss/?keywords=fundraising" },
  { name: "AFP Career Center", url: "https://careers.afpglobal.org/jobsrss/?keywords=philanthropy" },
  { name: "AFP Career Center", url: "https://careers.afpglobal.org/jobs/?display=rss&keywords=development" },
  { name: "CASE Jobs", url: "https://jobs.case.org/jobsrss/?keywords=development" },
  { name: "CASE Jobs", url: "https://jobs.case.org/jobsrss/?keywords=fundraising" },
  { name: "CASE Jobs", url: "https://jobs.case.org/jobsrss/?keywords=philanthropy" },
  { name: "CASE Jobs", url: "https://jobs.case.org/jobs/?display=rss&keywords=development" },
  { name: "NAIS Career Center", url: "https://jobs.nais.org/jobsrss/?keywords=development" },
  { name: "NAIS Career Center", url: "https://jobs.nais.org/jobsrss/?keywords=fundraising" },
  { name: "NAIS Career Center", url: "https://jobs.nais.org/jobsrss/?keywords=philanthropy" },
  { name: "NAIS Career Center", url: "https://jobs.nais.org/jobs/?display=rss&keywords=development" },
  { name: "AAM JobHQ", url: "https://careers.aam-us.org/jobsrss/?keywords=development" },
  { name: "AAM JobHQ", url: "https://careers.aam-us.org/jobsrss/?keywords=fundraising" },
  { name: "AAM JobHQ", url: "https://careers.aam-us.org/jobsrss/?keywords=philanthropy" },
  { name: "AAM JobHQ", url: "https://careers.aam-us.org/jobs/?display=rss&keywords=development" },
  { name: "Council of Nonprofits Jobs", url: "https://jobs.councilofnonprofits.org/jobsrss/?keywords=development" },
  { name: "Council of Nonprofits Jobs", url: "https://jobs.councilofnonprofits.org/jobsrss/?keywords=fundraising" },
  { name: "Council of Nonprofits Jobs", url: "https://jobs.councilofnonprofits.org/jobsrss/?keywords=philanthropy" },
  { name: "Council of Nonprofits Jobs", url: "https://jobs.councilofnonprofits.org/jobs/?display=rss&keywords=development" },
  { name: "Council on Foundations Jobs", url: "https://careers.cof.org/jobsrss/?keywords=development" },
  { name: "Council on Foundations Jobs", url: "https://careers.cof.org/jobsrss/?keywords=fundraising" },
  { name: "Council on Foundations Jobs", url: "https://careers.cof.org/jobsrss/?keywords=philanthropy" },
  { name: "Council on Foundations Jobs", url: "https://careers.cof.org/jobs/?display=rss&keywords=development" },
  { name: "NonProfit Times Jobs", url: "https://jobs.nonprofittimes.com/jobsrss/?keywords=development" },
  { name: "NonProfit Times Jobs", url: "https://jobs.nonprofittimes.com/jobsrss/?keywords=fundraising" },
  { name: "NonProfit Times Jobs", url: "https://jobs.nonprofittimes.com/jobsrss/?keywords=philanthropy" },
  { name: "NonProfit Times Jobs", url: "https://jobs.nonprofittimes.com/jobs/?display=rss&keywords=development" },
];

/** Advancement areas, matched against the job title. */
export const JOB_AREAS: { key: string; label: string; re: RegExp }[] = [
  { key: "leadership", label: "Leadership (VP, AVP, chief)", re: /\b(vice president|vice chancellor|vice provost|chief (advancement|development|philanthropy|external)|deputy chief of development|\bvp\b|\bavp\b|\bsvp\b|executive director,? (of )?(development|advancement|philanthropy)|president and ceo of .*foundation)/i },
  { key: "principal", label: "Principal and leadership gifts", re: /(principal gift|leadership gift|transformational gift|campaign director|director of campaigns?|capital campaign)/i },
  { key: "planned", label: "Gift planning", re: /(planned giv|gift planning|estate|legacy|bequest|trusts? and estates)/i },
  { key: "cfr", label: "Corporate and foundation relations", re: /(foundation relations|trusts and foundations|corporate (and|&) foundation|\bcfr\b|grant|corporate (relations|partnerships?|giving)|institutional (giving|partnerships)|sponsorship)/i },
  { key: "annual", label: "Annual and individual giving", re: /(annual (giving|fund)|leadership giving|digital (giving|fundraising)|giving day|individual giving|direct (mail|response)|membership|parent (and family )?giving|family giving|class giving|reunion|mid-?level giving|young alumni giving)/i },
  { key: "alumni", label: "Alumni relations", re: /alumni/i },
  { key: "services", label: "Advancement services and research", re: /(prospect (research|development|management|strategy|analyst|intelligence)|research analyst|advancement (services|operations|systems|analytics)|gift (processing|records|administration)|database|data (analyst|manager|operations)|crm|raiser|salesforce|development operations|fundraising operations)/i },
  { key: "stewardship", label: "Donor relations and stewardship", re: /(steward|donor (relations|engagement|experience|communications|services))/i },
  { key: "major", label: "Major gifts and development", re: /(major gift|gift officer|fundrais|philanthrop|advancement|development|giving|donor)/i },
];

/** Titles that use fundraising words but aren't fundraising jobs. */
const NOT_FUNDRAISING = /(child|career|professional|faculty|research|business|workforce|organi[sz]ational|leadership|software|web|program|economic|student|curriculum|instructional|staff|IP|educational|product|clinical|community|land|real estate|youth|talent|sales|lending|housing) development|\b(lecturer|professor|post-?doc|postdoc|adjunct|instructor|teacher|tutor|accountant|financial analyst|budget analyst|scientist|nurse|physician|welding|apprentice|counsel(or|ing))\b|sponsored (projects|programs|research)|(pre|post)-?award|research (grants?|administration|office)|grants? (administrator|accountant|compliance|financial)|\bGIFT (project|apprentice|master|instructional)|gifted|endowments? (&|and) gift|gifts? (&|and) endowment/i;
const FUNDRAISING = /(develop|advancement|fundrais|philanthrop|gift|giving|donor|alumni|reunion|steward|prospect|foundation relations|trusts and foundations|corporate (relations|partnerships|giving)|institutional (giving|partnerships)|grant|annual fund|planned|external (relations|affairs)|campaign|membership|sponsor)/i;

/** Is this a fundraising or advancement job, judged from its title? */
export const isFundraisingJob = (title: string) => FUNDRAISING.test(title) && !NOT_FUNDRAISING.test(title);

export function jobArea(title: string): string {
  return JOB_AREAS.find((a) => a.re.test(title))?.key ?? "other";
}

/** "Acme University: Director of Development" (job boards) or "Director of Development - Acme University". */
export function splitTitle(title: string): { title: string; employer: string } {
  const c = /^([^:]{3,140}):\s+(.{4,})$/.exec(title);
  if (c) return { employer: c[1].trim(), title: c[2].trim() };
  const m = /^(.*?)\s+[-–—|]\s+(.+)$/.exec(title);
  return m && m[1].length > 6 ? { title: m[1].trim(), employer: m[2].trim() } : { title, employer: "" };
}

function locationFrom(text: string): string {
  const m = /(?:location|located in)[:\s]+([A-Z][A-Za-z .'-]+,\s*(?:[A-Z]{2}|[A-Z][a-z]+))/.exec(text) ?? /\b([A-Z][a-z]+(?: [A-Z][a-z]+)?,\s*(?:AL|AK|AZ|AR|CA|CO|CT|DE|DC|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY))\b/.exec(text);
  if (/\bremote\b/i.test(text) && !m) return "Remote";
  return m ? m[1].trim() : "";
}

export async function refreshJobs(): Promise<{ added: number; sources: { source: string; found: number; fresh: number; error?: string }[] }> {
  const now = Date.now();
  const results = await pool(
    JOB_SOURCES,
    12,
    async (src) => {
      try {
        const res = await fetch(src.url, {
          headers: { "User-Agent": "TheComprehensiveCampaign/1.0 (+https://comprehensive-campaign.vercel.app)", Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml" },
          signal: AbortSignal.timeout(10_000),
          cache: "no-store",
        });
        if (!res.ok) return { src, entries: [], error: `HTTP ${res.status}` };
        const type = res.headers.get("content-type") ?? "";
        const xml = (await res.text()).slice(0, 3_000_000);
        if (!/xml|rss|atom/i.test(type) && !/^\s*<\?xml|<rss|<feed/i.test(xml)) return { src, entries: [], error: "not a feed" };
        return { src, entries: parseFeed(xml, src.name) };
      } catch (e) {
        return { src, entries: [] as ReturnType<typeof parseFeed>, error: e instanceof Error ? e.name : "failed" };
      }
    },
  );
  const rows = [];
  const seen = new Set<string>();
  const fresh = new Map<string, number>();
  for (const { src, entries } of results) {
    for (const e of entries.slice(0, 80)) {
      const at = e.publishedAt ? Math.min(e.publishedAt.getTime(), now) : now;
      if (at < now - 31 * 86_400_000) continue;
      const t = splitTitle(e.title);
      if (!isFundraisingJob(t.title)) continue;
      if (seen.has(e.url)) continue;
      seen.add(e.url);
      fresh.set(src.url, (fresh.get(src.url) ?? 0) + 1);
      rows.push({ url: e.url, title: t.title.slice(0, 200), employer: t.employer.slice(0, 120), location: locationFrom(`${e.title} ${e.summary}`).slice(0, 80), area: jobArea(t.title), source: src.name, summary: e.summary.slice(0, 280), postedAt: new Date(at) });
    }
  }
  const { count } = rows.length ? await db.job.createMany({ data: rows, skipDuplicates: true }) : { count: 0 };
  await db.job.deleteMany({ where: { postedById: null, postedAt: { lt: new Date(now - 60 * 86_400_000) } } });
  return { added: count, sources: results.map((r) => ({ source: `${new URL(r.src.url).hostname} ${new URL(r.src.url).searchParams.get("keywords")}${new URL(r.src.url).searchParams.get("page") ? " p" + new URL(r.src.url).searchParams.get("page") : ""}`, found: r.entries.length, fresh: fresh.get(r.src.url) ?? 0, ...(r.error ? { error: r.error } : {}) })) };
}

/** Runs fn over items with at most n in flight, keeping order. */
async function pool<T, R>(items: T[], n: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k]); }
  }));
  return out;
}
