import { applicationFile } from "@/lib/data/application-file";
import { getCurrentAccount } from "@/lib/data/account";
export async function GET(request: Request) {
  const { user, profile } = await getCurrentAccount();
  if (!user || profile?.role !== "student") return new Response(null, { status: 403 });
  return applicationFile(request, user.id, true);
}
