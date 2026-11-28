import ProviderEntryContent from "@/components/provider/ProviderEntryContent";
import { getCurrentAccount } from "@/lib/data/account";
import { getCurrentProvider } from "@/lib/data/providers";
import { redirect } from "next/navigation";

export default async function ListPropertyContent() {
  const [{ user, profile }, { provider }] = await Promise.all([
    getCurrentAccount(),
    getCurrentProvider(),
  ]);

  if (!user) {
    return <ProviderEntryContent variant="guest" />;
  }

  if (!provider) {
    if (profile?.role === "admin") {
      return <ProviderEntryContent variant="admin" />;
    }

    return <ProviderEntryContent variant="student" />;
  }

  redirect("/provider");
}
