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
        <li>Two-step sign-in with an authenticator app (time-based one-time codes), with single-use recovery codes. It is required for CC staff with admin access, and each organization can require it for its owners and admins or for everyone.</li>
        <li>Passwords are at least 12 characters, can&rsquo;t be common or easily guessed, and are checked against known data breaches (only a partial hash leaves our servers). They are stored only as bcrypt hashes.</li>
        <li>Two-step secrets are encrypted at rest with AES-256-GCM, and recovery codes are stored only as hashes.</li>
        <li>Sessions use secure, HTTP-only cookies. People are signed out after 8 hours without activity (30 minutes for CC staff with admin access) and after 14 days at most.</li>
        <li>Changing or resetting a password signs the person out everywhere else, and anyone can sign out their other devices from Sign-in and security.</li>
      </ul>

      <h2>In transit and at rest</h2>
      <ul>
        <li>All traffic uses HTTPS, enforced with HSTS.</li>
        <li>Pages are sent with a content security policy and protections against clickjacking, content sniffing and referrer leaks.</li>
        <li>Data is stored with established cloud hosting and database providers that encrypt data at rest.</li>
      </ul>

      <h2>Logging and accountability</h2>
      <ul>
        <li>Sign-ins, failed sign-ins and two-step codes, password changes, two-step changes, role changes and removals, each view and change of prospect research, and each data export are logged with the person and time. Organization owners and admins can review and download the log under Settings › Your data.</li>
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
        <li>Owners and admins can export prospects and gifts as spreadsheets, and download every record the organization has stored, at any time.</li>
        <li>When an organization leaves, we delete its records within 90 days of a request.</li>
      </ul>

      <h2>Platform safeguards</h2>
      <ul>
        <li>Repeated failed sign-ins are paused for 15 minutes, and password-reset requests are rate-limited.</li>
        <li>Every form is validated on the server, and every database query is scoped to the signed-in organization.</li>
        <li>Data exports are protected against spreadsheet formula injection.</li>
        <li>Downloading donor data or a full export requires re-entering your password (and two-step code, if on) within the last 10 minutes.</li>
        <li>Pages send a strict content security policy: only scripts the app itself delivers can run, which blocks injected scripts. Pages can&rsquo;t be embedded in other sites.</li>
        <li>The database is a managed service that stores data redundantly and supports restoring to an earlier point in time within the provider&rsquo;s restore window. Application releases can be rolled back in minutes.</li>
        <li>Software dependencies are checked for known vulnerabilities before each release and automatically every week.</li>
        <li>Actions by CC staff with admin access, such as changing an organization&rsquo;s people or features, appear in that organization&rsquo;s own access log.</li>
        <li>Changes to the platform are reviewed and tested before release, with an automated test suite.</li>
      </ul>

      <h2>Incident response</h2>
      <ul>
        <li>We investigate suspected incidents immediately, contain them, and notify affected organizations within 72 hours of confirming a breach.</li>
        <li>After an incident we share what happened and what we changed so it doesn&rsquo;t happen again.</li>
        <li>To report a security problem or a suspected vulnerability, email <a href="mailto:security@comprehensivecampaign.com">security@comprehensivecampaign.com</a>.</li>
      </ul>

      <h2>What we ask of every user</h2>
      <ul>
        <li>Use a strong password you don&rsquo;t use anywhere else, and never share it or your session.</li>
        <li>Sign out on shared computers, and lock your screen when you step away.</li>
        <li>Download donor exports only when needed, keep them on organization-managed devices, and delete them when done.</li>
        <li>Never paste donor information into AI tools outside the platform.</li>
        <li>Report a lost device, a suspicious email asking for your password, or anything that looks wrong within 24 hours to your administrator and to us at <a href="mailto:security@comprehensivecampaign.com">security@comprehensivecampaign.com</a>.</li>
        <li>Follow the <a href="/acceptable-use">Acceptable Use Policy</a>, especially on sensitive information.</li>
      </ul>

      <h2>Reviews</h2>
      <p>We&rsquo;re glad to complete your institution&rsquo;s security questionnaire (HECVAT or your own), and our <a href="/dpa">Data Processing Agreement</a> is accepted by each organization&rsquo;s owner. To report a security concern, contact us through the form on our home page (also listed at <a href="/.well-known/security.txt">/.well-known/security.txt</a>) and we will respond promptly.</p>
    </LegalPage>
  );
}
