import ActionSubmitButton from "@/components/ui/ActionSubmitButton";
import UniversitySearchSelect from "@/components/forms/UniversitySearchSelect";
import { createPropertyDraft } from "@/app/provider/properties/new/actions";
import AmenitySelector from "@/components/provider/AmenitySelector";
import RequiredFeeFields from "@/components/provider/RequiredFeeFields";
import type { Amenity } from "@/lib/data/amenities";
import type { University } from "@/lib/data/universities";

export default function HostelRegistrationForm({
  universities,
  amenities,
}: {
  universities: University[];
  amenities: Amenity[];
}) {
  return (
    <form action={createPropertyDraft} className="space-y-6">
      <section className="rounded-2xl border border-[var(--portal-line)] bg-white p-5 sm:p-7">
        <h2 className="text-base font-semibold text-[var(--portal-ink)]">
          Property basics
        </h2>
        <p className="mt-1 text-sm leading-6 text-[var(--portal-muted)]">
          Share the property information De Crown Agency needs to review your
          submission. Do not enter room counts or availability; the agency
          registers and manages physical rooms.
        </p>

        <div className="mt-6 grid gap-5 sm:grid-cols-2">
          <label className="sm:col-span-2">
            <span className="mb-1.5 block text-xs font-semibold text-[var(--portal-ink)]">
              Hostel name
            </span>
            <input
              required
              minLength={3}
              maxLength={120}
              name="name"
              autoComplete="organization"
              className="w-full rounded-xl border border-[var(--portal-line)] bg-white px-3.5 py-3 text-sm text-[var(--portal-ink)] outline-none transition focus:border-[var(--portal-navy)] focus:ring-2 focus:ring-[var(--portal-blue-soft)]"
            />
          </label>

          <label>
            <span className="mb-1.5 block text-xs font-semibold text-[var(--portal-ink)]">
              University served
            </span>
            <UniversitySearchSelect
              universities={universities}
              name="universityId"
              valueMode="id"
              required
              inputClassName="w-full rounded-xl border border-[var(--portal-line)] bg-white px-3.5 py-3 text-sm text-[var(--portal-ink)] outline-none transition focus:border-[var(--portal-navy)] focus:ring-2 focus:ring-[var(--portal-blue-soft)]"
            />
          </label>

          <label>
            <span className="mb-1.5 block text-xs font-semibold text-[var(--portal-ink)]">
              Area or neighbourhood
            </span>
            <input
              required
              minLength={2}
              maxLength={160}
              name="area"
              autoComplete="address-level2"
              className="w-full rounded-xl border border-[var(--portal-line)] bg-white px-3.5 py-3 text-sm text-[var(--portal-ink)] outline-none transition focus:border-[var(--portal-navy)] focus:ring-2 focus:ring-[var(--portal-blue-soft)]"
            />
          </label>

          <label className="sm:col-span-2">
            <span className="mb-1.5 block text-xs font-semibold text-[var(--portal-ink)]">
              Property description
              <span className="ml-1 font-normal text-[var(--portal-muted)]">
                (optional)
              </span>
            </span>
            <textarea
              maxLength={4000}
              name="description"
              rows={5}
              className="w-full resize-y rounded-xl border border-[var(--portal-line)] bg-white px-3.5 py-3 text-sm leading-6 text-[var(--portal-ink)] outline-none transition focus:border-[var(--portal-navy)] focus:ring-2 focus:ring-[var(--portal-blue-soft)]"
            />
          </label>

          <label className="sm:col-span-2">
            <span className="mb-1.5 block text-xs font-semibold text-[var(--portal-ink)]">
              Distance or location note{" "}
              <span className="ml-1 font-normal text-[var(--portal-muted)]">
                (optional)
              </span>
            </span>
            <input
              maxLength={160}
              name="distanceLabel"
              placeholder="For example, near the north campus gate"
              className="w-full rounded-xl border border-[var(--portal-line)] bg-white px-3.5 py-3 text-sm text-[var(--portal-ink)] outline-none transition focus:border-[var(--portal-navy)] focus:ring-2 focus:ring-[var(--portal-blue-soft)]"
            />
          </label>
        </div>
      </section>

      <section className="rounded-2xl border border-[var(--portal-line)] bg-white p-5 sm:p-7">
        <h2 className="text-base font-semibold text-[var(--portal-ink)]">
          Room type proposal
        </h2>
        <p className="mt-1 text-sm leading-6 text-[var(--portal-muted)]">
          Suggest a room type and annual rent for agency review. Do not enter
          room counts or availability; the agency registers and manages physical
          rooms.
        </p>
        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <label>
            <span className="mb-1.5 block text-xs font-semibold text-[var(--portal-ink)]">
              Room type
            </span>
            <input
              required
              minLength={2}
              maxLength={120}
              name="roomTypeName"
              placeholder="Self-contained room"
              className="w-full rounded-xl border border-[var(--portal-line)] bg-white px-3.5 py-3 text-sm text-[var(--portal-ink)] outline-none focus:border-[var(--portal-navy)]"
            />
          </label>
          <label>
            <span className="mb-1.5 block text-xs font-semibold text-[var(--portal-ink)]">
              Proposed annual rent (₦)
            </span>
            <input
              required
              type="number"
              min="0.01"
              step="0.01"
              name="annualRent"
              placeholder="250000"
              className="w-full rounded-xl border border-[var(--portal-line)] bg-white px-3.5 py-3 text-sm text-[var(--portal-ink)] outline-none focus:border-[var(--portal-navy)]"
            />
          </label>
        </div>
        <div className="mt-6 border-t border-[var(--portal-line)] pt-5">
          <RequiredFeeFields />
        </div>
      </section>

      <section className="rounded-2xl border border-[var(--portal-line)] bg-white p-5 sm:p-7">
        <AmenitySelector amenities={amenities} />
      </section>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-xl text-xs leading-5 text-[var(--portal-muted)]">
          Your details, room and fee proposals, and selected amenities are saved
          for De Crown Agency review. Nothing is published or activated until
          the agency approves it.
        </p>
        <ActionSubmitButton
          pendingText="Registering…"
          className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[var(--portal-navy)] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[var(--portal-blue)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--portal-navy)]"
        >
          Register hostel
        </ActionSubmitButton>
      </div>
    </form>
  );
}
