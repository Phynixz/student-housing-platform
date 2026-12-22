import AdminPeople from "@/components/admin/AdminPeople";
import type { PeopleQuery } from "@/lib/data/admin-people";

export default function Page({searchParams}: {searchParams: Promise<PeopleQuery>}) {
  return <AdminPeople section="landlords" searchParams={searchParams} />;
}
