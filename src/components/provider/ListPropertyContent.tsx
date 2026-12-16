import ProviderEntryContent from "@/components/provider/ProviderEntryContent";
import { getCurrentProvider } from "@/lib/data/providers";
import { redirect } from "next/navigation";

export default async function ListPropertyContent() {
  const { user, profile, provider } = await getCurrentProvider();

  if (!user) {
    return <ProviderEntryContent variant="guest" />;
  }

  if (profile?.role === "admin") {
    return <ProviderEntryContent variant="admin" />;
  }

  if (profile?.role === "student") {
    return <ProviderEntryContent variant="student" />;
  }

  if (profile?.role === "provider") {
    if (!provider) {
      return <ProviderEntryContent variant="provider" />;
    }

    if (["landlord", "property_manager"].includes(provider.provider_type)) {
      redirect("/provider");
    }
  }

  return <ProviderEntryContent variant="unavailable" />;
}
