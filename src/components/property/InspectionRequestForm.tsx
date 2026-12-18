"use client";

import Link from "next/link";
import { useActionState, useState } from "react";

import {
  requestInspection,
  type InspectionBookingContext,
  type InspectionActionState,
} from "@/app/properties/inspection-actions";

const initialInspectionActionState: InspectionActionState = {
  status: "idle",
  message: "",
};

const currencyFormatter = new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
  maximumFractionDigits: 0,
});

export interface InspectionRoomTypeOption {
  id: string;
  name: string;
  annualRent: number;
  availableRooms: number;
}

interface InspectionRequestFormProps {
  propertyId: string;
  propertySlug: string;
  propertyName: string;
  initialRoomTypeId?: string;
  universityId?: string | null;
  sessionId?: string;
  roomTypes: InspectionRoomTypeOption[];
  availabilityUnavailable?: boolean;
}

function bookingReviewHref(context: InspectionBookingContext) {
  const query = new URLSearchParams({
    step: "roomType",
    propertyId: context.propertyId,
    roomTypeId: context.roomTypeId,
  });

  if (context.universityId) {
    query.set("universityId", context.universityId);
  }

  if (context.sessionId) {
    query.set("sessionId", context.sessionId);
  }

  return `/book?${query.toString()}`;
}

function localDateString() {
  const today = new Date();

  return [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, "0"),
    String(today.getDate()).padStart(2, "0"),
  ].join("-");
}

export default function InspectionRequestForm({
  propertyId,
  propertySlug,
  propertyName,
  initialRoomTypeId,
  universityId,
  sessionId,
  roomTypes,
  availabilityUnavailable = false,
}: InspectionRequestFormProps) {
  const [state, formAction, isPending] = useActionState(
    requestInspection,
    initialInspectionActionState,
  );
  const availableRoomTypes = roomTypes.filter(
    (room) => room.availableRooms > 0,
  );
  const initialSelectedRoomTypeId =
    availableRoomTypes.find((room) => room.id === initialRoomTypeId)?.id ??
    availableRoomTypes[0]?.id ??
    "";
  const [selectedRoomTypeId, setSelectedRoomTypeId] = useState(
    initialSelectedRoomTypeId,
  );

  if (state.status === "success") {
    const selectedRoomType = roomTypes.find(
      (room) => room.id === state.bookingContext.roomTypeId,
    );

    return (
      <div
        id="inspection-request"
        role="status"
        className="rounded-3xl border border-emerald-200 bg-white p-6"
      >
        <p className="text-sm font-bold uppercase tracking-wide text-[var(--emerald)]">
          Inspection requested
        </p>
        <h2 className="mt-3 text-2xl font-bold text-[var(--forest)]">
          Your request for {propertyName} has been sent.
        </h2>
        <p className="mt-3 text-sm leading-6 text-[var(--muted)]">
          {selectedRoomType
            ? `You selected ${selectedRoomType.name}. `
            : ""}
          The agency will review your request. This does not reserve a room. Continue to the booking review
          whenever you are ready; no booking or payment is created here.
        </p>

        <Link
          href={bookingReviewHref(state.bookingContext)}
          className="mt-6 inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[var(--forest)] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[var(--emerald)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)]"
        >
          Continue to booking review
        </Link>
        <Link
          href="/account/inspections"
          className="mt-4 inline-flex text-sm font-semibold text-[var(--emerald)] underline-offset-4 hover:underline"
        >
          Track inspection request
        </Link>
      </div>
    );
  }

  if (availableRoomTypes.length === 0) {
    return (
      <div
        id="inspection-request"
        className="rounded-[1.75rem] border border-[#dce6f1] bg-white p-6 shadow-[0_18px_45px_-30px_rgba(16,42,86,0.3)] sm:p-7"
      >
        <p className="text-sm font-bold uppercase tracking-wide text-[var(--emerald)]">
          Request an inspection
        </p>
        {state.status === "error" ? (
          <p
            role="alert"
            className="mt-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
          >
            {state.message}
          </p>
        ) : null}
        <h2 className="mt-3 text-2xl font-bold text-[var(--forest)]">
          {availabilityUnavailable ? "Room availability is temporarily unavailable." : "No rooms available to inspect right now."}
        </h2>
        <p className="mt-3 text-sm leading-6 text-[var(--muted)]">
          {availabilityUnavailable
            ? "We can’t confirm rooms for the current booking period right now. Please check again later."
            : "There are no verified rooms available to select for the current booking period. This does not necessarily mean the residence is full."}
        </p>
        <Link
          href="/explore"
          className="mt-6 inline-flex rounded-xl bg-[var(--forest)] px-5 py-3 text-sm font-semibold text-white"
        >
          Browse other homes
        </Link>
      </div>
    );
  }

  return (
    <form
      id="inspection-request"
      action={formAction}
      className="rounded-[1.75rem] border border-[#dce6f1] bg-white p-6 shadow-[0_18px_45px_-30px_rgba(16,42,86,0.3)] sm:p-7"
    >
      <input type="hidden" name="propertyId" value={propertyId} />
      <input type="hidden" name="propertySlug" value={propertySlug} />
      <input type="hidden" name="universityId" value={universityId ?? ""} />
      <input type="hidden" name="sessionId" value={sessionId ?? ""} />

      <p className="text-sm font-bold uppercase tracking-wide text-[var(--emerald)]">
        Request an inspection
      </p>

      <h2 className="mt-3 text-2xl font-bold text-[var(--forest)]">
        Interested in {propertyName}?
      </h2>

      <p className="mt-3 text-sm leading-6 text-[var(--muted)]">
        An inspection is optional and separate from booking. Choose a preferred
        date and provide the phone number the agency should use to coordinate
        a visit. You will be asked to sign in if you are not already using a
        student account.
      </p>

      {state.status === "error" ? (
        <div
          role="alert"
          className="mt-5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
        >
          {state.message}
        </div>
      ) : null}

      <div className="mt-6 grid gap-4">
        <label>
          <span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
            Room type
          </span>
          <select
            required
            name="roomTypeId"
            value={availableRoomTypes.some((room) => room.id === selectedRoomTypeId) ? selectedRoomTypeId : availableRoomTypes[0]?.id ?? ""}
            onChange={(event) => setSelectedRoomTypeId(event.target.value)}
            className="w-full rounded-xl border border-[var(--border)] bg-white px-4 py-3 outline-none transition focus:border-[var(--emerald)]"
          >
            {availableRoomTypes.map((room) => (
              <option key={room.id} value={room.id}>
                {room.name} — {currencyFormatter.format(room.annualRent)} / year
              </option>
            ))}
          </select>
          <span className="mt-1.5 block text-xs text-[var(--muted)]">
            Availability is listing information and may change. An inspection
            request does not reserve a room.
          </span>
        </label>

        <label>
          <span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
            Phone number
          </span>
          <input
            required
            minLength={7}
            maxLength={30}
            name="phone"
            type="tel"
            autoComplete="tel"
            placeholder="e.g. 08012345678"
            className="w-full rounded-xl border border-[var(--border)] px-4 py-3 outline-none transition focus:border-[var(--emerald)]"
          />
        </label>

        <label>
          <span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
            Preferred date
          </span>
          <input
            required
            min={localDateString()}
            name="preferredDate"
            type="date"
            className="w-full rounded-xl border border-[var(--border)] px-4 py-3 outline-none transition focus:border-[var(--emerald)]"
          />
        </label>
      </div>

      <fieldset className="mt-4">
        <legend className="mb-2 block text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
          How many people plan to stay?
        </legend>
        <div className="grid grid-cols-4 gap-2">
          {["1", "2", "3", "4+"].map((size) => (
            <label
              key={size}
              className="flex cursor-pointer items-center justify-center rounded-xl border border-[var(--border)] px-3 py-3 text-sm font-semibold text-[var(--forest)] has-[:checked]:border-[var(--forest)] has-[:checked]:bg-[var(--cream)]"
            >
              <input
                required
                type="radio"
                name="occupantGroupSize"
                value={size}
                className="sr-only"
              />
              {size}
            </label>
          ))}
        </div>
        <p className="mt-2 text-xs leading-5 text-[var(--muted)]">
          This helps the agency understand your accommodation needs. We do not ask for photos or unnecessary identity documents.
        </p>
      </fieldset>

      <label className="mt-4 block">
        <span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
          Note (optional)
        </span>
        <textarea
          name="note"
          rows={4}
          maxLength={1000}
          placeholder="Anything the agency should know before the inspection?"
          className="w-full resize-y rounded-xl border border-[var(--border)] px-4 py-3 outline-none transition focus:border-[var(--emerald)]"
        />
      </label>

      <button
        type="submit"
        disabled={isPending}
        className="mt-6 w-full rounded-xl bg-[var(--forest)] px-5 py-3 font-semibold text-white transition hover:bg-[var(--emerald)] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isPending ? "Sending request…" : "Request inspection"}
      </button>

      <p className="mt-3 text-xs leading-5 text-[var(--muted)]">
        Requesting an inspection does not reserve the room or authorize any
        payment.
      </p>
    </form>
  );
}
