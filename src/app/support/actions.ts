"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { supabaseSecretRest } from "@/lib/supabase/secret-rest";
import { getCurrentAccount } from "@/lib/data/account";
import { supabaseAuthenticatedRest } from "@/lib/supabase/authenticated-rest";

const supportCategories = ["account", "property", "inspection", "payment", "privacy", "other"] as const;

function supportRedirect(embedded: boolean, type: "error" | "message", message: string) {
  redirect((embedded ? "/account/profile" : "/support") + "?" + type + "=" + encodeURIComponent(message));
}

export async function submitSupportRequest(embedded: boolean, formData: FormData) {
  const { user } = await getCurrentAccount();

  if (!user) {
    redirect("/login?next=/support");
  }

  const category = String(formData.get("category") ?? "").trim();
  const subject = String(formData.get("subject") ?? "").trim();
  const message = String(formData.get("message") ?? "").trim();

  if (!user.email) {
    supportRedirect(
      embedded,
      "error",
      "Your account needs a confirmed email address. You can contact support directly by email.",
    );
  }

  if (!supportCategories.includes(category as (typeof supportCategories)[number])) {
    supportRedirect(embedded, "error", "Choose the topic that best fits your request.");
  }

  if (subject.length < 5 || subject.length > 120) {
    supportRedirect(embedded, "error", "Use a subject between 5 and 120 characters.");
  }

  if (message.length < 20 || message.length > 2000) {
    supportRedirect(embedded, "error", "Use a message between 20 and 2,000 characters.");
  }

  try {
    await supabaseAuthenticatedRest("support_requests", {
      method: "POST",
      prefer: "return=minimal",
      body: JSON.stringify({
        user_id: user.id,
        contact_email: user.email,
        category,
        subject,
        message,
        status: "open",
      }),
    });
  } catch {
    supportRedirect(
      embedded,
      "error",
      "Your message could not be sent. Please try again or email support directly.",
    );
  }

  revalidatePath("/admin/operations");
  supportRedirect(
    embedded,
    "message",
    "Your support request has been sent. Check the conversation for replies.",
  );
}

export async function replyToSupport(embedded: boolean, form: FormData) {
  const { user } = await getCurrentAccount();
  if (!user) redirect("/login?next=/support");
  const id = String(form.get("id"));
  const message = String(form.get("message") ?? "").trim();
  try {
    if (!/^[a-f0-9-]{36}$/i.test(id) || !message || message.length > 2000) throw new Error();
    const ticket = await supabaseAuthenticatedRest<unknown[]>(
      "support_requests?select=id&id=eq." + id + "&user_id=eq." + user.id,
    );
    if (ticket.length !== 1) throw new Error();
    await supabaseSecretRest("support_messages", {
      method: "POST",
      headers: { "x-agency-actor": user.id },
      body: JSON.stringify({ request_id: id, message, sender: "customer" }),
    });
  } catch {
    supportRedirect(embedded, "error", "Unable to reply. Check that the ticket is still open.");
  }
  supportRedirect(embedded, "message", "Reply sent.");
}

export async function requestMaintenance(form: FormData) {
  const { user } = await getCurrentAccount();
  if (!user) redirect("/login?next=/account");
  const id = String(form.get("id"));
  const issue = String(form.get("issue") ?? "").trim();
  try {
    if (!/^[a-f0-9-]{36}$/i.test(id) || issue.length < 5 || issue.length > 1500) throw new Error();
    const stays = await supabaseSecretRest<unknown[]>(
      "maintenance_stays?select=id&id=eq." + id + "&student_user_id=eq." + user.id,
    );
    if (stays.length !== 1) throw new Error();
    await supabaseSecretRest("maintenance_requests", {
      method: "POST",
      headers: { "x-agency-actor": user.id },
      body: JSON.stringify({ booking_id: id, issue }),
    });
  } catch {
    redirect("/account?error=Unable+to+report+issue.");
  }
  redirect("/account?message=Maintenance+request+received.");
}
