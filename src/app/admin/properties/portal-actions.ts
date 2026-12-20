"use server";
import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/data/admin";
import { adminRest } from "@/lib/admin/rest";
import { uploadPublication } from "@/lib/supabase/secret-rest";

export async function handlePropertyRequest(form: FormData) {
  await requireAdmin("/admin/properties");
  const id = String(form.get("id"));
  const property = String(form.get("property"));
  const status = String(form.get("status"));
  const feedback = String(form.get("feedback") ?? "").trim();
  if (!/^[a-f0-9-]{36}$/i.test(property)) redirect("/admin/properties");
  let saved = false;
  if (
    /^[a-f0-9-]{36}$/i.test(id) &&
    ["approved", "declined"].includes(status) &&
    feedback &&
    feedback.length <= 1000
  ) {
    const rows = await adminRest<unknown[]>(
      "portal_requests?id=eq." + id + "&property_id=eq." + property + "&status=eq.pending&select=id",
      {
        method: "PATCH",
        prefer: "return=representation",
        body: JSON.stringify({ status, feedback, reviewed_at: new Date().toISOString() }),
      },
    ).catch(() => []);
    saved = rows.length === 1;
  }
  redirect(
    "/admin/properties?property=" +
      property +
      (saved
        ? "&message=Decision+sent.+No+inventory+or+pricing+changes+were+made."
        : "&error=Could+not+record+decision."),
  );
}

export async function publishDocument(form: FormData) {
  await requireAdmin("/admin/properties");
  const id = String(form.get("property"));
  const target = String(form.get("recipient"));
  const title = String(form.get("title") ?? "").trim();
  const category = String(form.get("category"));
  const file = form.get("file");
  if (!/^[a-f0-9-]{36}$/i.test(id)) redirect("/admin/properties");
  const url = "/admin/properties?property=" + id;
  try {
    if (
      !form.has("confirm") ||
      !title ||
      title.length > 120 ||
      !(file instanceof File) ||
      file.size > 900000 ||
      (await file.slice(0, 5).text()) !== "%PDF-"
    )
      throw new Error();
    if (target !== "provider" && !/^[a-f0-9-]{36}$/i.test(target)) throw new Error();
    if (!["agreement", "inspection", "statement", "receipt", "check_in", "house_rules"].includes(category))
      throw new Error();
    const path = id + "/" + randomUUID();
    await uploadPublication(path, file);
    await adminRest("agency_publications", {
      method: "POST",
      body: JSON.stringify({
        property_id: id,
        booking_id: target === "provider" ? null : target,
        audience: target === "provider" ? "provider" : "student",
        category,
        title,
        object_path: path,
      }),
    });
  } catch {
    redirect(url + "&error=Document+could+not+be+published.+Check+recipient+and+PDF.");
  }
  redirect(url + "&message=Document+published.");
}
