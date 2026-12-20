import { getCurrentAccount } from "@/lib/data/account";
import { getPrivateStorageObject, supabaseSecretRest } from "@/lib/supabase/secret-rest";
import { requireLandlord } from "@/lib/data/landlord-auth";

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id") ?? "";
  const { user, profile } = await getCurrentAccount();
  if (!user || !profile || !/^[a-f0-9-]{36}$/i.test(id)) return new Response(null, { status: 404 });
  const student = profile.role === "student";
  const provider = student ? null : (await requireLandlord()).provider;
  const [row] = await supabaseSecretRest<{ object_path: string }[]>(
    "agency_publications?select=object_path,properties!inner(provider_id)&id=eq." +
      id +
      "&recipient=eq." +
      user.id +
      (provider ? "&audience=eq.provider&properties.provider_id=eq." + provider.id : "&audience=eq.student"),
  );
  if (!row || !/^[a-f0-9-]{36}\/[a-f0-9-]{36}$/i.test(row.object_path))
    return new Response(null, { status: 404 });
  const file = await getPrivateStorageObject("agency-publications", row.object_path);
  if (!file.ok) return new Response(null, { status: 404 });
  await supabaseSecretRest("audit_events", {
    method: "POST",
    body: JSON.stringify({
      actor: user.id,
      action: "download",
      entity: "agency_publications",
      record_id: id,
    }),
  });
  return new Response(file.body, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": "attachment; filename=agency-document.pdf",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
