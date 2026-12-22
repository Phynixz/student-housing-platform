import "server-only";
import { notFound } from "next/navigation";
import { canAccess } from "@/lib/admin/permissions";
import { requireAdmin } from "@/lib/data/admin";
import { supabaseSecretRest as load } from "@/lib/supabase/secret-rest";

export type PeopleQuery = { id?: string; view?: string; page?: string; q?: string; propertyId?: string };
export type Student = { id: string; full_name: string | null; created_at: string; universities: {name: string} | null };
export const studentFields = "id,full_name,created_at,universities(name)";
const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;

export function recordId(value: unknown) {
  if (typeof value !== "string" || !uuid.test(value)) notFound();
  return value;
}

export async function studentProfile(value: unknown) {
  await requireAdmin("/admin/students");
  const [student] = await load<Student[]>(
    "profiles?select=" + studentFields + "&role=eq.student&id=eq." + recordId(value),
  );
  return student ?? notFound();
}

export type Stay = {
  id: string;
  property_id: string;
  property: string;
  room_code: string;
  session: string;
  session_starts_on: string;
  session_ends_on: string;
  student_user_id: string;
  property_room_id: string;
  academic_session_id: string;
  confirmed_check_in: string | null;
  full_name: string | null;
  status: string;
  confirmed: boolean;
};

export async function stays(
  params: PeopleQuery,
  scope: {student?: string; properties?: string[]} = {},
) {
  await requireAdmin("/admin/bookings");
  const page = Math.min(100000, Math.max(1, Math.trunc(Number(params.page)) || 1));
  const q = typeof params.q === "string" ? params.q.trim().slice(0,80) : "";
  const query = new URLSearchParams({
    select: "id,property_id,property,room_code,session,session_starts_on,session_ends_on,student_user_id,full_name,status,confirmed,academic_session_id,property_room_id,confirmed_check_in",
    order: "session_starts_on.desc,id", limit:"13", offset: String((page-1)*12),
  });
  if (scope.student) query.set("student_user_id", "eq." + recordId(scope.student));
  if (scope.properties) {
    if (!scope.properties.length) return {page,q,rows:[],more:false};
    query.set("property_id", "in.(" + scope.properties.map(recordId).join(",") + ")");
  } else if (params.propertyId) query.set("property_id", "eq." + recordId(params.propertyId));
  if (q && uuid.test(q)) query.set("id", "eq." + q);
  else if (q) {
    // The PostgREST OR grammar also interprets encoded parentheses and commas.
    const term = q.replace(/[^\p{Letter}\p{Number} '-]/gu," ").trim();
    if (!term) return {page,q,rows:[],more:false};
    query.set("or", "(" + ["full_name","room_code","property","session"].map(
      key => key + ".ilike.*" + term.replaceAll(" ", "*") + "*",
    ).join(",") + ")");
  }
  const rows = await load<Stay[]>("stay_directory?" + query);
  return {page,q,rows:rows.slice(0,12),more:rows.length > 12};
}

export async function bookingDetails(value: unknown) {
  const actor = await requireAdmin("/admin/bookings");
  const id = recordId(value);
  const [booking] = await load<Stay[]>("stay_directory?select=*&id=eq." + id);
  if (!booking) notFound();
  const [[room],attempts,cases] = await Promise.all([
    load<{property_room_id:string;properties:{provider_id:string}}[]>(
      "room_reservations?select=property_room_id,properties(provider_id)&id=eq." + id),
    canAccess(actor.role,"/admin/payments") ? load<Receipt[]>(
      "payment_statement?select=" + receiptFields + "&booking_id=eq." + id + "&order=created_at.desc",
    ) : null,
    load<{id:string;created_at:string;status:string}[]>(
      "financial_cases?select=id,created_at,status&kind=eq.cancellation&booking_id=eq." + id + "&order=created_at.desc"),
  ]);
  return { booking, room, attempts, cases };
}

const receiptFields = "reference,booking_id,property_name,mode,payment_status,paid_kobo,landlord_due_kobo,landlord_received_kobo,reconciliation_status,created_at";
type Receipt = {
  reference:string; booking_id:string; property_name:string; mode:string; payment_status:string;
  paid_kobo:number|null; landlord_due_kobo:number|null; landlord_received_kobo:number|null;
  reconciliation_status:string; created_at:string;
};

export async function profilePayments(person: "students"|"landlords", id:string, page:number) {
  await requireAdmin("/admin/" + person);
  await requireAdmin("/admin/payments");
  const field = person === "students" ? "student_id" : "provider_id";
  return load<Receipt[]>("payment_statement?select=" + receiptFields + "&" + field +
    "=eq." + recordId(id) + "&order=created_at.desc,reference&limit=13&offset=" + (page-1)*12);
}
