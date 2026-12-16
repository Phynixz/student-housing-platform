import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Suspense } from "react";

import LandlordShell from "@/components/portal/LandlordShell";
import PortalLoading from "@/components/portal/PortalLoading";
import { requireLandlord } from "@/lib/data/landlord-auth";

import "./portal.css";

export const instant = false;

export const metadata: Metadata = {
  title: "Landlord portal",
  description:
    "Monitor your property portfolio, verified revenue and the activity De Crown Agency performs on your behalf.",
};

async function LandlordWorkspace({
  children,
}: {
  children: ReactNode;
}) {
  const { user, profile, provider } = await requireLandlord();

  const accountName =
    profile?.full_name?.trim() ||
    provider.display_name?.trim() ||
    user.email?.split("@")[0] ||
    "Landlord";

  return (
    <div className="portal">
      <LandlordShell
        provider={{
          displayName: provider.display_name,
          type: provider.provider_type,
          verificationStatus: provider.verification_status,
        }}
        account={{
          name: accountName,
          email: user.email ?? "",
        }}
      >
        {children}
      </LandlordShell>
    </div>
  );
}

export default function LandlordPortalLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<div className="portal px-5 py-8"><PortalLoading /></div>}>
      <LandlordWorkspace>{children}</LandlordWorkspace>
    </Suspense>
  );
}
