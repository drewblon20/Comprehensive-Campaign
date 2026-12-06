import { LegalPage } from "@/components/LegalPage";

export const metadata = { title: "Privacy Policy" };

export default function Privacy() {
  return (
    <LegalPage title="Privacy Policy" intro="How The Comprehensive Campaign (“CC,” “we”) collects, uses and protects information.">
      <h2>Two kinds of information</h2>
      <p><b>About you, the user.</b> When you create an account we collect your name, work email, password (stored only as a one-way hash), organization, role and the profile details you choose to add. We also record how the platform is used, such as pages visited and time spent, so we can improve it and show your organization&rsquo;s leaders how their team is learning.</p>
      <p><b>About your organization&rsquo;s donors.</b> Organizations may add prospect and gift records, import them from a CRM, and add prospect research. That information belongs to your organization. We process it only to provide the platform to your organization, following its instructions. Your organization is responsible for having the right to share it with us.</p>

      <h2>How we use information</h2>
      <ul>
        <li>To run the platform: sign-in, training progress, readiness, the pipeline, practice meetings, campaign pages and community features.</li>
        <li>To send account email: invites, password resets and, if you leave it on, a weekly &ldquo;Your week&rdquo; summary. You can turn the weekly email off in your profile.</li>
        <li>To keep the platform secure and to fix problems.</li>
        <li>To improve the platform, using aggregated usage that does not identify donors.</li>
      </ul>
      <p>We do not sell personal information, and we do not use donor information for advertising or share it with other organizations on the platform.</p>

      <h2>What other members can see</h2>
      <p>Your organization&rsquo;s leaders see your training progress, readiness and activity. If you post in community discussions, comment, or list yourself in the peer directory, other members of the platform see your name, title and organization with what you post. Donor and gift records are never shown to other organizations, and public campaign pages show only totals, never donor names or gift amounts.</p>

      <h2>Service providers</h2>
      <p>We use a small number of providers to run the platform, under agreements that limit their use of the information to providing their service:</p>
      <ul>
        <li>Hosting, database and file storage providers, which store the platform and its data.</li>
        <li>Anthropic, which provides the AI models behind the donor simulator, AI strategist, scenario writing and prospect research. When you use those features, the relevant information is sent to Anthropic to produce a response. Anthropic&rsquo;s commercial terms do not allow it to train its models on that information.</li>
        <li>Tavus, for the optional video version of the donor simulator.</li>
        <li>An email delivery provider, for account email.</li>
      </ul>

      <h2>Prospect research</h2>
      <p>Organizations may use the platform to record information about prospects from public sources, such as property records, securities filings, foundation filings, news and published donor lists. The platform&rsquo;s research tools are designed to exclude sensitive information such as health, religion, ethnicity, sexual orientation, family matters and political views. Views and changes to research are logged so each organization can see who accessed it. Anyone who wants to know what an organization holds about them should contact that organization directly.</p>

      <h2>Retention and deletion</h2>
      <p>We keep information for as long as your organization uses the platform. Organization admins can export their prospect and gift records at any time. When an organization leaves, we delete its records within 90 days of a request, except where we must keep something for legal reasons. You can ask us to delete your own account at any time.</p>

      <h2>Security</h2>
      <p>See our <a href="/security">Security page</a> for how we protect information.</p>

      <h2>Cookies</h2>
      <p>We use only the cookies needed to keep you signed in and secure. We don&rsquo;t use advertising or cross-site tracking cookies. Public campaign pages count visits without identifying visitors.</p>

      <h2>Your rights</h2>
      <p>Depending on where you live, you may have the right to know what information we hold about you, get a copy, correct it, delete it, or object to or limit how it is used. Residents of California and other US states with privacy laws have these rights under those laws, and people in the EU and UK have them under the GDPR. We don&rsquo;t sell or &ldquo;share&rdquo; personal information for targeted advertising. To use your rights, contact us; we will verify your request and answer within 45 days (30 days in the EU and UK). We won&rsquo;t treat you differently for using them.</p>
      <p>If you are a donor or prospect of an organization that uses the platform, that organization controls your information. Contact it directly; we will help it respond.</p>

      <h2>International users</h2>
      <p>We store and process information in the United States. Where the law requires, we protect transfers with the European Commission&rsquo;s Standard Contractual Clauses, which are part of our <a href="/dpa">Data Processing Agreement</a>.</p>

      <h2>Students and education records</h2>
      <p>The platform is not designed to hold student education records. Institutions subject to FERPA should not upload them unless they have decided the use is permitted, in which case CC acts as a school official under the institution&rsquo;s direct control.</p>

      <h2>Breaches</h2>
      <p>If a security incident affects your information, we will tell affected organizations within 72 hours of confirming it, and help them notify people where the law requires.</p>

      <h2>Children</h2>
      <p>The platform is for professionals and volunteers and is not intended for anyone under 18.</p>

      <h2>Changes</h2>
      <p>If we make a material change to this policy we will update the date above and let account holders know.</p>
    </LegalPage>
  );
}
