import Link from "next/link";
import { Suspense } from "react";
import AdminPageHeading from "@/components/admin/AdminPageHeading";
import AdminWorkspaceNav from "@/components/admin/AdminWorkspaceNav";
import { requireAdmin } from "@/lib/data/admin";
import { exactRoomCheckoutAvailable } from "@/lib/payments/paystack";

const destinations = [
  ["/admin/staff","Staff & permissions","Invite staff, assign roles and manage access."],
  ["/admin/inventory?view=institutions","Institutions","Manage the partner directory and locations."],
  ["/admin/inventory?view=sessions","Academic sessions","Set booking dates and schedule session changes."],
  ["/admin/payments?view=settings","Financial settings","Set service fee bands and review maintenance reserve terms."],
  ["/admin/payments?view=payouts","Landlord payout accounts","Manage verified test subaccounts for checkout."],
];

async function Settings() {
  await requireAdmin("/admin/settings");
  const mode=exactRoomCheckoutAvailable() ? process.env.EXACT_ROOM_PAYMENT_MODE : "Unavailable";
  return <div className="admin-page">
    <AdminPageHeading title="System settings">Manage agency access and the rules used across the portals.</AdminPageHeading>
    <dl className="agency-facts">
      <div><dt>Exact-room checkout</dt><dd className="capitalize">{mode}</dd></div>
      <div><dt>Refund execution</dt><dd>Disabled</dd></div>
      <div><dt>Maintenance deductions</dt><dd>Disabled</dd></div>
    </dl>
    <nav aria-label="System settings" className="admin-card">
      <ul className="admin-queue">
        {destinations.map(([href,title,detail])=><li key={href}>
          <Link className="admin-queue-link" href={href}><span><strong>{title}</strong><small>{detail}</small></span>
          <span aria-hidden="true">→</span></Link>
        </li>)}
      </ul>
    </nav>
  </div>;
}

export default function Page() {
  return <AdminWorkspaceNav current="settings">
    <Suspense fallback={<p role="status">Loading settings…</p>}><Settings/></Suspense>
  </AdminWorkspaceNav>;
}
