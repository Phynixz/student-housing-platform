import { applicationFile } from "@/lib/data/application-file";
import { requireAdmin } from "@/lib/data/admin";
export async function GET(request: Request) {
  const staff = await requireAdmin("/admin/applications");
  return applicationFile(request, staff.email);
}
