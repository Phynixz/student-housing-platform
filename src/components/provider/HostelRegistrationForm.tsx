import { createPropertyDraft } from "@/app/provider/properties/new/actions";
import { updatePropertyDraft } from "@/app/provider/properties/edit-actions";
import UniversitySearchSelect from "@/components/forms/UniversitySearchSelect";
import ActionStateForm from "@/components/provider/ActionStateForm";
import AmenitySelector from "@/components/provider/AmenitySelector";
import PropertyRegistrationSteps from "@/components/provider/PropertyRegistrationSteps";
import RequiredFeeFields from "@/components/provider/RequiredFeeFields";
import ActionSubmitButton from "@/components/ui/ActionSubmitButton";
import type { Amenity } from "@/lib/data/amenities";
import type { University } from "@/lib/data/universities";

const fieldClass = "w-full rounded-lg border border-[var(--portal-line)] bg-white px-3 py-2.5 text-sm text-[var(--portal-ink)] focus:border-[var(--portal-navy)]";
const labelClass = "mb-1.5 block text-sm font-semibold text-[var(--portal-ink)]";
const submitClass = "min-h-11 rounded-lg bg-[var(--portal-navy)] px-4 text-sm font-semibold text-white hover:bg-[var(--portal-blue)]";

export default function HostelRegistrationForm({
  universities,
  amenities,
  mode = "register",
  property,
  roomCountAvailable = true,
}: {
  universities: University[];
  amenities: Amenity[];
  mode?: "register" | "edit";
  roomCountAvailable?: boolean;
  property?: {
    id: string;
    name: string;
    university_id: string;
    area: string;
    description: string;
    distance_label: string | null;
  };
}) {
  const basics = (
    <div className="grid gap-4">
      <label>
        <span className={labelClass}>Hostel name (required)</span>
        <input name="name" defaultValue={property?.name} autoComplete="organization" required minLength={3} maxLength={120} className={fieldClass} />
      </label>
      <label>
        <span className={labelClass}>Description (optional for the draft)</span>
        <textarea name="description" defaultValue={property?.description} maxLength={4000} rows={4} className={fieldClass} />
        <span className="mt-1 block text-xs text-[var(--portal-muted)]">The final listing needs a description of at least 20 characters.</span>
      </label>
    </div>
  );

  const location = (
    <div className="grid gap-4 sm:grid-cols-2">
      <label>
        <span className={labelClass}>University served (required)</span>
        <UniversitySearchSelect universities={universities} name="universityId" valueMode="id"
          value={property?.university_id} required inputClassName={fieldClass} />
      </label>
      <label>
        <span className={labelClass}>Area or neighbourhood (required)</span>
        <input name="area" defaultValue={property?.area} autoComplete="address-level2" required minLength={2} maxLength={160} className={fieldClass} />
      </label>
      <label className="sm:col-span-2">
        <span className={labelClass}>Location note (optional)</span>
        <input name="distanceLabel" defaultValue={property?.distance_label ?? ""} maxLength={160}
          placeholder="For example, near the north campus gate" className={fieldClass} />
      </label>
    </div>
  );

  if (mode === "edit") {
    return (
      <ActionStateForm action={updatePropertyDraft} className="space-y-6">
        <input type="hidden" name="propertyId" value={property?.id} />
        {basics}
        {location}
        <ActionSubmitButton pendingText="Saving changes…" className={submitClass}>Save property information</ActionSubmitButton>
      </ActionStateForm>
    );
  }

  return (
    <PropertyRegistrationSteps action={createPropertyDraft} steps={[
      { title: "Start with your hostel", content: basics },
      { title: "Where is it?", content: location },
      { title: "What does it offer?", description: "Select the amenities available to students. You can leave this step blank.", content: <AmenitySelector amenities={amenities} /> },
      {
        title: "Report rooms and propose rent",
        description: "Report your total number of rooms and propose a room type. De Crown Agency registers the individual rooms and manages availability.",
        content: (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="sm:col-span-2">
                <span className={labelClass}>Total physical rooms (required)</span>
                <input name="reportedPhysicalRoomCount" type="number" min={1} max={2147483647} step={1} inputMode="numeric" required
                  aria-describedby="room-count-help" className={fieldClass} />
                <span id="room-count-help" className="mt-1 block text-xs text-[var(--portal-muted)]">Count actual rooms in the building. Each shared room counts once.</span>
              </label>
              <label>
                <span className={labelClass}>Proposed room type (required)</span>
                <input name="roomTypeName" required minLength={2} maxLength={120} placeholder="Self-contained room" className={fieldClass} />
              </label>
              <label>
                <span className={labelClass}>Proposed annual rent in naira (required)</span>
                <input name="annualRent" type="number" min={0.01} step={0.01} required className={fieldClass} />
              </label>
            </div>
            <RequiredFeeFields />
            <p className="text-sm text-[var(--portal-muted)]">Save your draft to add photos now or finish later from My Properties.</p>
          </>
        ),
      },
    ]} actions={<ActionSubmitButton pendingText="Saving draft…" disabled={!roomCountAvailable} className={submitClass}>Save draft and add photos</ActionSubmitButton>} />
  );
}
