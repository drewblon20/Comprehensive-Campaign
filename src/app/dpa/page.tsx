import { LegalPage } from "@/components/LegalPage";

export const metadata = { title: "Data Processing Agreement" };

export default function Dpa() {
  return (
    <LegalPage title="Data Processing Agreement" intro="This agreement (“DPA”) is between your organization (the “Customer,” the controller) and The Comprehensive Campaign (“CC,” the processor). It forms part of the Terms of Service and covers personal information CC processes for the Customer.">
      <h2>1. What data, and why</h2>
      <ul>
        <li><b>Data subjects:</b> the Customer&rsquo;s donors, prospects, alumni, volunteers and board members, and the Customer&rsquo;s users.</li>
        <li><b>Data:</b> names, contact and location details, giving history, wealth and affinity indicators, contact reports, relationships, research from public sources, and user account and usage data.</li>
        <li><b>Purpose:</b> providing the platform to the Customer: pipeline and gift tracking, research, training and readiness, campaign pages and reporting. Nothing else.</li>
        <li><b>Duration:</b> for as long as the Customer uses the platform, plus the deletion period below.</li>
      </ul>
      <h2>2. CC&rsquo;s commitments</h2>
      <ul>
        <li>Process the Customer&rsquo;s data only on its documented instructions (its use of the platform and its settings), unless the law requires otherwise, in which case CC will tell the Customer first where allowed.</li>
        <li>Never sell the data, use it for advertising, combine it with other customers&rsquo; data, or show donor records to other organizations.</li>
        <li>Never use the Customer&rsquo;s donor data to train AI models, and use AI providers only under terms that forbid them from doing so.</li>
        <li>Make sure everyone at CC with access is bound by confidentiality and has access only when needed to support the Customer.</li>
        <li>Keep the security measures on the <a href="/security">Security page</a> in place and improve them over time.</li>
        <li>Help the Customer answer requests from people exercising their privacy rights (access, correction, deletion, opt-out), and with security reviews and assessments, within a reasonable time.</li>
      </ul>
      <h2>3. Subprocessors</h2>
      <p>The Customer authorizes CC to use these subprocessors, each under a written agreement with protections at least as strong as this DPA:</p>
      <ul>
        <li>Vercel Inc. (application hosting), United States.</li>
        <li>The managed PostgreSQL database provider used by CC (data storage), United States.</li>
        <li>Anthropic PBC (AI models for the simulator, research, strategy and writing tools), United States.</li>
        <li>Tavus Inc. (optional video practice donor), United States.</li>
        <li>ElevenLabs Inc. (narration of training content; no donor data), United States.</li>
        <li>Resend Inc. (account email delivery), United States.</li>
      </ul>
      <p>CC will give at least 30 days&rsquo; notice before adding or replacing a subprocessor. The Customer may object on reasonable data-protection grounds; if we can&rsquo;t resolve the objection, the Customer may end the affected service.</p>
      <h2>4. Security incidents</h2>
      <p>CC will notify the Customer without undue delay, and within 72 hours, after confirming a breach affecting the Customer&rsquo;s data. The notice will describe what happened, the data involved, likely consequences and the steps taken. CC will cooperate with the Customer&rsquo;s investigation and any notices it must give to individuals or regulators.</p>
      <h2>5. Location and transfers</h2>
      <p>Data is stored and processed in the United States. If the Customer&rsquo;s data includes people in the EU, UK or Switzerland, the parties agree to the European Commission&rsquo;s Standard Contractual Clauses (Module 2) and the UK Addendum, which are incorporated by reference.</p>
      <h2>6. US state privacy laws</h2>
      <p>Where US state privacy laws apply (such as the California Consumer Privacy Act), CC acts as a &ldquo;service provider&rdquo; or &ldquo;processor&rdquo; and will not sell or share the data, retain or use it outside the direct business relationship, or combine it with other data except as the law allows.</p>
      <h2>7. Audits</h2>
      <p>Once a year, or after a security incident, the Customer may ask for information showing CC&rsquo;s compliance with this DPA, including a completed security questionnaire. On-site audits require 30 days&rsquo; notice, happen during business hours and are at the Customer&rsquo;s cost.</p>
      <h2>8. Return and deletion</h2>
      <p>The Customer can export its prospect and gift data at any time from Settings. When the Customer leaves, CC deletes its data within 90 days of a written request, and from backups within a further 35 days, unless the law requires CC to keep it, and will confirm deletion in writing on request.</p>
      <h2>9. Customer responsibilities</h2>
      <p>The Customer is responsible for having a lawful basis to give CC its data, for the accuracy of the instructions it gives, and for honoring its donors&rsquo; privacy choices (including &ldquo;do not solicit&rdquo; and anonymity requests).</p>
      <h2>10. Order of precedence</h2>
      <p>If this DPA conflicts with the Terms of Service on the processing of personal data, this DPA wins. A signed agreement between CC and the Customer overrides both where it says so.</p>
    </LegalPage>
  );
}
