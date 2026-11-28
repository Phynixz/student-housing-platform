"use client";

import { useState } from "react";

export interface RequiredFeeProposal {
  label: string;
  amount: number;
}

interface FeeRow {
  id: number;
  label: string;
  amount: string;
}

interface RequiredFeeFieldsProps {
  initialFees?: RequiredFeeProposal[];
}

export default function RequiredFeeFields({
  initialFees = [],
}: RequiredFeeFieldsProps) {
  const [rows, setRows] = useState<FeeRow[]>(() =>
    initialFees.length > 0
      ? initialFees.map((fee, id) => ({
          id,
          label: fee.label,
          amount: String(fee.amount),
        }))
      : [{ id: 0, label: "", amount: "" }],
  );

  function addRow() {
    setRows((current) => [
      ...current,
      {
        id: current.reduce((max, row) => Math.max(max, row.id), -1) + 1,
        label: "",
        amount: "",
      },
    ]);
  }

  function removeRow(id: number) {
    setRows((current) => current.filter((row) => row.id !== id));
  }

  return (
    <fieldset>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <legend className="text-sm font-semibold text-[var(--portal-ink)]">
            Required fees
          </legend>
          <p className="mt-1 text-xs leading-5 text-[var(--portal-muted)]">
            Propose mandatory costs for agency review. The agency approves
            pricing before it is used.
          </p>
        </div>
        <button
          type="button"
          onClick={addRow}
          disabled={rows.length >= 20}
          className="rounded-lg border border-[var(--portal-line)] px-3 py-2 text-xs font-semibold text-[var(--portal-navy)] disabled:opacity-50"
        >
          Add fee
        </button>
      </div>

      <div className="mt-4 space-y-3">
        {rows.map((row) => (
          <div
            key={row.id}
            className="grid gap-3 sm:grid-cols-[1fr_0.55fr_auto]"
          >
            <label>
              <span className="sr-only">Required fee name</span>
              <input
                name="feeLabel"
                type="text"
                maxLength={120}
                defaultValue={row.label}
                placeholder="e.g. Agreement / documentation"
                className="w-full rounded-xl border border-[var(--portal-line)] bg-white px-3.5 py-3 text-sm text-[var(--portal-ink)] outline-none focus:border-[var(--portal-navy)]"
              />
            </label>
            <label>
              <span className="sr-only">Required fee amount in naira</span>
              <input
                name="feeAmount"
                type="number"
                min="0"
                step="0.01"
                defaultValue={row.amount}
                placeholder="Amount (₦)"
                className="w-full rounded-xl border border-[var(--portal-line)] bg-white px-3.5 py-3 text-sm text-[var(--portal-ink)] outline-none focus:border-[var(--portal-navy)]"
              />
            </label>
            <button
              type="button"
              onClick={() => removeRow(row.id)}
              disabled={rows.length === 1}
              className="rounded-lg px-3 py-2 text-sm font-semibold text-[var(--portal-muted)] disabled:cursor-not-allowed disabled:opacity-30"
            >
              Remove
            </button>
          </div>
        ))}
      </div>
    </fieldset>
  );
}
