"use server";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/data/admin";
import { adminRest } from "@/lib/admin/rest";
import { financialReason } from "@/lib/admin/finance";
import { recordFailure } from "@/lib/admin/audit";
import { uuid } from "@/lib/data/financial-ledger";
const path = "/admin/payments/ledger";
export async function reconcile(form: FormData) {
  const actor = await requireAdmin(path);
  const reason = await financialReason(form, actor.email);
  const id = String(form.get("id")),
    kind = String(form.get("kind")),
    evidence = String(form.get("evidence") ?? "").trim();
  const raw = String(form.get("amount") ?? "").trim();
  const amount = kind === "review" ? null : Number(raw);
  if (
    !uuid.test(id) ||
    !["review", "settlement", "adjustment"].includes(kind) ||
    evidence.length < 4 ||
    evidence.length > 120 ||
    (amount !== null && (!/^-?\d+$/.test(raw) || !Number.isSafeInteger(amount))) ||
    !form.has("checked")
  ) {
    await recordFailure(
      actor.email,
      "reconcile",
      "financial_transactions",
      uuid.test(id) ? id : "unknown",
      "Invalid evidence or amount",
    );
    redirect(path + "?error=Check+your+evidence+and+whole+kobo+amount.");
  }
  const entry = await adminRest<string>("rpc/reconcile_transaction", {
    method: "POST",
    reason,
    auditId: id,
    body: JSON.stringify({ p_original: id, p_kind: kind, p_amount: amount, p_evidence: evidence }),
  }).catch(() => null);
  redirect(
    path +
      (entry
        ? "?message=Entry+recorded.+No+money+moved."
        : "?error=Check+the+reference,+payment+and+any+existing+entries."),
  );
}
