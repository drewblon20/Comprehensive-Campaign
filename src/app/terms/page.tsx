import { LegalPage } from "@/components/LegalPage";

export const metadata = { title: "Terms of Service" };

export default function Terms() {
  return (
    <LegalPage title="Terms of Service" intro="The terms for using The Comprehensive Campaign (“CC,” “we”). If your organization has a signed agreement with us, that agreement controls where it differs from these terms.">
      <h2>Accounts</h2>
      <p>You need an account to use the platform. Keep your password private and tell us if you think someone else has used your account. The person who creates an organization&rsquo;s account, and the admins they appoint, manage who has access and at what level.</p>

      <h2>Your organization&rsquo;s data</h2>
      <p>Your organization owns the donor, prospect, gift and campaign information it adds. You give us permission to store and process it only to provide the platform to you. You are responsible for having the right to share it with us, for keeping it accurate, and for using it in line with the law and your own policies. You can export it at any time.</p>

      <h2>Our content</h2>
      <p>CC Academy lessons, scenarios, guides, videos and the platform itself belong to CC. Your organization&rsquo;s members may use them for their own professional development and work while your organization has access. Please don&rsquo;t copy or resell them.</p>

      <h2>Acceptable use</h2>
      <p>Everyone agrees to the <a href="/acceptable-use">Acceptable Use Policy</a> and the user duties on the <a href="/security">Security page</a>. Your organization&rsquo;s owner also accepts the <a href="/dpa">Data Processing Agreement</a> for donor data. In short:</p>
      <ul>
        <li>Use prospect research only for legitimate fundraising, with public information, and never to harass, discriminate or pressure anyone.</li>
        <li>Don&rsquo;t record sensitive personal information about donors, such as health, religion, ethnicity, sexual orientation or political views.</li>
        <li>Be respectful in community discussions. We may remove posts or suspend accounts that are abusive, misleading or off-topic.</li>
        <li>Don&rsquo;t attempt to access other organizations&rsquo; information, disrupt the platform or misuse its AI features.</li>
      </ul>

      <h2>AI features</h2>
      <p>The donor simulator, AI strategist, scenario writing and prospect research use AI. Their outputs, including capacity estimates and suggested asks, are starting points for professional judgment. They can be wrong, and they are not financial, legal or tax advice. Check important facts, especially before acting on research, and involve qualified advisors on gift planning.</p>

      <h2>Fees</h2>
      <p>Fees, if any, are set out in your organization&rsquo;s agreement or pilot terms with CC. Board members and volunteers never pay to join.</p>

      <h2>Availability and changes</h2>
      <p>We work to keep the platform available and to improve it. We may add, change or pause features, and we will tell organizations in advance about changes that significantly affect them.</p>

      <h2>Ending access</h2>
      <p>Your organization can stop using the platform at any time and export its data first. We may suspend access for serious or repeated breaches of these terms. After an organization leaves, we delete its records as described in the <a href="/privacy">Privacy Policy</a>.</p>

      <h2>Disclaimers and liability</h2>
      <p>The platform is provided as is. To the extent the law allows, CC is not liable for indirect or consequential losses, or for fundraising outcomes, and our total liability is limited to the fees your organization paid us in the twelve months before a claim.</p>

      <h2>Changes to these terms</h2>
      <p>If we make a material change, we will update the date above and let account holders know before it takes effect.</p>
    </LegalPage>
  );
}
