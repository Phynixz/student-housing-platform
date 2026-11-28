import { redirect } from "next/navigation";

export const instant = false;

interface EditPropertyPageProps {
  params: Promise<{
    id: string;
  }>;
}

export default async function EditPropertyPage({
  params,
}: EditPropertyPageProps) {
  const { id } = await params;
  redirect(`/provider/properties/${encodeURIComponent(id)}`);
}
