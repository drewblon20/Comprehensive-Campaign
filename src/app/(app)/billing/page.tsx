import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { canManageBilling, STAFF_ROLES } from "@/lib/permissions";
import { PLANS, monthlyPrice, seatsAllowed } from "@/lib/plans";
import { changePlan } from "../../actions";
import { ActionForm } from "@/components/ActionForm";
import { moneyFull } from "@/lib/format";

export const metadata = { title: "Plan" };

export default async function Billing({ searchParams }: { searchParams: Promise<{ switched?: string }> }) {
  const { switched } = await searchParams;
  const s = await requireSession(canManageBilling);
  const staff = await db.membership.count({ where: { orgId: s.org.id, role: { in: STAFF_ROLES } } });
  const testMode = process.env.BILLING_TEST_MODE === "true";
  return (
    <main className="band">
      <div className="wrap">
        <div className="vh">
          <div>
            <h1>Your plan</h1>
            <p className="muted">
              You're on <b>{PLANS[s.org.plan].name}</b> with {staff} staff seat{staff === 1 ? "" : "s"}: {moneyFull(monthlyPrice(s.org.plan, staff))} a month. Board members and volunteers are always free. Pay yearly and get 2 months free.
            </p>
          </div>
        </div>
        {switched && <p className="msg ok" role="status" style={{ marginBottom: 12 }}>You&apos;re now on {PLANS[s.org.plan].name}.</p>}
        {testMode && <p className="msg ok" style={{ marginBottom: 20 }}>Test mode: payments aren't connected yet, so switching plans doesn't charge anything.</p>}
        <div className="tiers">
          {Object.values(PLANS).map((p) => {
            const current = p.id === s.org.plan;
            const fits = seatsAllowed(p.id, staff);
            return (
              <div key={p.id} className={"tier" + (current ? " pick" : "")}>
                <h2>{p.name}</h2>
                <div className="price">${p.base} <small>/ month</small></div>
                <p className="muted">{p.included} staff seats included{p.extraSeat ? `, then $${p.extraSeat} each` : ""}.</p>
                <ul>{p.features.map((f) => <li key={f}>{f}</li>)}</ul>
                <p><b>{moneyFull(monthlyPrice(p.id, staff))}/month</b> <span className="muted">for your {staff} staff · {moneyFull(monthlyPrice(p.id, staff, true))}/month billed yearly</span></p>
                {current ? (
                  <span className="tag dark">Current plan</span>
                ) : fits ? (
                  <ActionForm action={changePlan} submitLabel={`Switch to ${p.name}`} className="form one">
                    <input type="hidden" name="plan" value={p.id} />
                  </ActionForm>
                ) : (
                  <p className="muted small">Fits up to {p.included} staff. Move some staff to free roles first.</p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </main>
  );
}
