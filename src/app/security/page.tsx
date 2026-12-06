import { LegalPage } from "@/components/LegalPage";

export const metadata = { title: "Security" };

export default function Security() {
  return (
    <LegalPage title="Security and donor data" intro="How The Comprehensive Campaign protects your organization’s information, for advancement, IT and compliance teams.">
      <h2>Access</h2>
      <ul>
        <li>Every person belongs to an organization, and organizations can never see each other&rsquo;s donors, prospects, gifts or research.</li>
        <li>Within an organization, access follows role and tier. Board members and volunteers see only the prospects assigned to them and never see gifts or research.</li>
        <li>Admins can require staff to use a work email on your domain.</li>
        <li>CC staff access organization data only to support you or keep the platform running.</li>
      </ul>

      <h2>Accounts and sign-in</h2>
      <ul>
        <li>Passwords are at least 10 characters and stored only as bcrypt hashes.</li>
        <li>Sessions use secure, HTTP-only cookies and expire after 30 days.</li>
        <li>Resetting a password signs the person out everywhere else.</li>
      </ul>

      <h2>In transit and at rest</h2>
      <ul>
        <li>All traffic uses HTTPS.</li>
        <li>Data is stored with established cloud hosting and database providers that encrypt data at rest.</li>
      </ul>

      <h2>Logging and accountability</h2>
      <ul>
        <li>Each view and change of prospect research, and each data export, is logged with the person and time. Organization owners and admins can review the log under Settings › Your data.</li>
        <li>Prospect research is limited to public, professional and philanthropic information, and the research tools exclude sensitive categories by design.</li>
      </ul>

      <h2>AI</h2>
      <ul>
        <li>AI features send only what a task needs. The AI strategist replaces prospect names with reference codes.</li>
        <li>Our AI provider, Anthropic, does not train its models on information sent through its commercial API.</li>
        <li>AI research suggestions are never saved to a donor record until a person reviews and applies them.</li>
      </ul>

      <h2>Your data, your control</h2>
      <ul>
        <li>Owners and admins can export prospects and gifts as spreadsheets at any time.</li>
        <li>When an organization leaves, we delete its records within 90 days of a request.</li>
      </ul>

      <h2>Reviews</h2>
      <p>We&rsquo;re glad to complete your institution&rsquo;s security questionnaire and to sign a data processing agreement. To report a security concern, contact us through the form on our home page and we will respond promptly.</p>
    </LegalPage>
  );
}
