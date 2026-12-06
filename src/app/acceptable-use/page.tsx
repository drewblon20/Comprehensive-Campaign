import { LegalPage } from "@/components/LegalPage";

export const metadata = { title: "Acceptable Use Policy" };

export default function AcceptableUse() {
  return (
    <LegalPage title="Acceptable Use Policy" intro="The rules everyone on The Comprehensive Campaign agrees to follow, so donors, colleagues and organizations can trust the platform.">
      <h2>1. Ethical prospect research</h2>
      <ul>
        <li>Research people only for a legitimate fundraising purpose of your own organization, such as qualifying, cultivating or stewarding a prospect.</li>
        <li>Use public or properly obtained information: property records, securities filings, foundation tax filings, news, published donor lists and information the person shared with your organization.</li>
        <li>Follow the Apra Statement of Ethics and the AFP Code of Ethical Standards. Record facts, not gossip or speculation about private lives.</li>
        <li>Never pretend to be someone else, use deception, or buy or scrape information you are not allowed to use.</li>
        <li>Delete or correct information when you learn it is wrong, or when a donor asks your organization to.</li>
      </ul>
      <h2>2. Sensitive information you must not record</h2>
      <p>Do not add to prospect records, contact reports, notes, research or AI prompts any information about a person&rsquo;s:</p>
      <ul>
        <li>health or medical conditions, disability, or genetic information;</li>
        <li>religion or beliefs, racial or ethnic origin, sexual orientation or gender identity;</li>
        <li>political opinions or union membership;</li>
        <li>immigration status, criminal history, or financial account numbers, Social Security or tax ID numbers;</li>
        <li>family disputes, divorce details or children&rsquo;s personal information;</li>
        <li>student education records covered by FERPA, unless your institution has authorized that use.</li>
      </ul>
      <p>If a donor shares something sensitive with you, record only what your organization needs, such as &ldquo;prefers meetings in the morning,&rdquo; not the reason.</p>
      <h2>3. Using AI responsibly</h2>
      <ul>
        <li>Treat AI outputs (capacity estimates, strategies, suggested asks, written reports) as drafts. Check them before you act or share them.</li>
        <li>Confirm identity before relying on AI research about anyone with a common name.</li>
        <li>Don&rsquo;t use AI features to make decisions about employment, credit, housing or insurance, or to profile people by sensitive traits.</li>
        <li>Don&rsquo;t try to make the AI produce harmful, deceptive or discriminatory content, or get around its safeguards.</li>
      </ul>
      <h2>4. Community and conduct</h2>
      <ul>
        <li>Be respectful and professional in discussions, comments, live sessions and conversations. No harassment, discrimination, threats or sexual content.</li>
        <li>Never post donor names, gift amounts or confidential information about your organization or anyone else&rsquo;s in community spaces.</li>
        <li>Don&rsquo;t advertise, spam, recruit away other members&rsquo; staff, or share content you don&rsquo;t have the right to share.</li>
        <li>Recordings of live sessions and practice meetings are for learning. Don&rsquo;t share them outside the platform.</li>
      </ul>
      <h2>5. Accounts and access</h2>
      <ul>
        <li>One person per account. Don&rsquo;t share your password or let anyone else use your session.</li>
        <li>Use only the access your organization gave you. Don&rsquo;t try to see other organizations&rsquo; data, test the platform&rsquo;s security without written permission, or overload it.</li>
        <li>Export donor data only for your organization&rsquo;s work, and store exports securely. Exports are logged.</li>
      </ul>
      <h2>6. Reporting and enforcement</h2>
      <p>Report anything that breaks this policy, or a suspected security problem, through the contact form or to your organization&rsquo;s administrator. We may remove content, limit features or suspend accounts that break this policy, and we will tell the organization&rsquo;s administrators when we do.</p>
    </LegalPage>
  );
}
