import { getCurrentAccount } from "@/lib/data/account";
import { supabaseSecretRest } from "@/lib/supabase/secret-rest";
import { requireLandlord } from "@/lib/data/landlord-auth";

export default async function AgencyDocuments({ booking }: { booking?: string }) {
  const { user, profile } = await getCurrentAccount();
  if (!user || !profile) return null;
  if (booking && profile.role !== "student") return null;
  if (!booking) await requireLandlord();
  const rows = await supabaseSecretRest<
    { id: string; title: string; category: string; created_at: string; properties: { name: string } }[]
  >(
    "agency_publications?select=id,title,category,created_at,properties(name)&recipient=eq." +
      user.id +
      (booking
        ? "&audience=eq.student&booking_id=eq." + encodeURIComponent(booking)
        : "&audience=eq.provider") +
      "&order=created_at.desc",
  );
  return (
    <section className="grid gap-2 rounded-lg border bg-white p-4 text-sm">
      <h3 className="font-bold">Agency documents</h3>
      {rows.length ? (
        rows.map((row) => (
          <div key={row.id}>
            <a className="font-semibold underline" href={"/api/agency-documents?id=" + row.id}>
              {row.title} (PDF)
            </a>
            <p>
              {row.properties.name} · {row.category.replaceAll("_", " ")} · {row.created_at.slice(0, 10)}
            </p>
          </div>
        ))
      ) : (
        <p>No published documents yet.</p>
      )}
    </section>
  );
}
