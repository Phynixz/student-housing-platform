"use client";

import { useRef, useState } from "react";

import { createPropertyDraft } from "@/app/provider/properties/new/actions";
import UniversitySearchSelect from "@/components/forms/UniversitySearchSelect";
import type { Amenity } from "@/lib/data/amenities";
import type { University } from "@/lib/data/universities";

interface PropertyDraftFormProps {
  universities: University[];
  amenities: Amenity[];
}

type PropertyField =
  | "name"
  | "universityId"
  | "area"
  | "description";

type FieldErrors = Partial<Record<PropertyField, string>>;

interface DraftFee {
  key: string;
  label: string;
  amount: string;
  required: boolean;
}

interface DraftRoom {
  key: string;
  name: string;
  annualRent: string;
  capacity: string;
  totalCount: string;
  availableCount: string;
  fees: DraftFee[];
}

let roomSequence = 0;
let feeSequence = 0;

function newFee(): DraftFee {
  feeSequence += 1;
  return { key: `fee-${feeSequence}`, label: "", amount: "", required: true };
}

function newRoom(): DraftRoom {
  roomSequence += 1;
  return {
    key: `room-${roomSequence}`,
    name: "",
    annualRent: "",
    capacity: "1",
    totalCount: "1",
    availableCount: "1",
    fees: [newFee()],
  };
}

function ErrorMessage({ message }: { message?: string }) {
  if (!message) {
    return null;
  }

  return (
    <p className="mt-1.5 text-sm font-medium text-red-700" role="alert">
      {message}
    </p>
  );
}

function inputValue(form: HTMLFormElement, name: string) {
  const field = form.elements.namedItem(name);

  if (
    field instanceof HTMLInputElement ||
    field instanceof HTMLTextAreaElement ||
    field instanceof HTMLSelectElement
  ) {
    return field.value;
  }

  return "";
}

export default function PropertyDraftForm({
  universities,
  amenities,
}: PropertyDraftFormProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const [rooms, setRooms] = useState<DraftRoom[]>(() => [newRoom()]);
  const [allAmenitiesSelected, setAllAmenitiesSelected] = useState(false);
  const [selectedUniversityId, setSelectedUniversityId] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formErrors, setFormErrors] = useState<string[]>([]);

  function updateRoom(key: string, patch: Partial<DraftRoom>) {
    setRooms((current) =>
      current.map((room) => (room.key === key ? { ...room, ...patch } : room)),
    );
  }

  function addRoom() {
    setRooms((current) => [...current, newRoom()]);
  }

  function removeRoom(key: string) {
    setRooms((current) => {
      const next = current.filter((room) => room.key !== key);
      return next.length > 0 ? next : [newRoom()];
    });
  }

  function updateFee(roomKey: string, feeKey: string, patch: Partial<DraftFee>) {
    setRooms((current) =>
      current.map((room) =>
        room.key === roomKey
          ? {
              ...room,
              fees: room.fees.map((fee) =>
                fee.key === feeKey ? { ...fee, ...patch } : fee,
              ),
            }
          : room,
      ),
    );
  }

  function addFee(roomKey: string) {
    setRooms((current) =>
      current.map((room) =>
        room.key === roomKey
          ? { ...room, fees: [...room.fees, newFee()] }
          : room,
      ),
    );
  }

  function removeFee(roomKey: string, feeKey: string) {
    setRooms((current) =>
      current.map((room) =>
        room.key === roomKey
          ? {
              ...room,
              fees:
                room.fees.length > 1
                  ? room.fees.filter((fee) => fee.key !== feeKey)
                  : [newFee()],
            }
          : room,
      ),
    );
  }

  function syncAllAmenitiesSelected() {
    const form = formRef.current;

    if (!form) {
      return;
    }

    const amenityFields = Array.from(
      form.querySelectorAll<HTMLInputElement>('input[name="amenities"]'),
    );

    setAllAmenitiesSelected(
      amenityFields.length > 0 && amenityFields.every((field) => field.checked),
    );
  }

  function toggleAllAmenities() {
    const form = formRef.current;

    if (!form) {
      return;
    }

    const nextChecked = !allAmenitiesSelected;

    form
      .querySelectorAll<HTMLInputElement>('input[name="amenities"]')
      .forEach((field) => {
        field.checked = nextChecked;
      });

    setAllAmenitiesSelected(nextChecked);
  }

  function validatePropertyForm(form: HTMLFormElement) {
    const errors: FieldErrors = {};
    const messages: string[] = [];
    const name = inputValue(form, "name").trim();
    const universityId = inputValue(form, "universityId");
    const area = inputValue(form, "area").trim();
    const description = inputValue(form, "description").trim();

    if (name.length < 3) {
      errors.name = "Enter a property name with at least 3 characters.";
    }

    if (!universityId) {
      errors.universityId = "Choose the university this property serves.";
    }

    if (area.length < 2) {
      errors.area = "Enter the property area or neighbourhood.";
    }

    if (description.length < 20) {
      errors.description =
        "Describe the property in at least 20 characters so students know what to expect.";
    }

    if (rooms.length === 0) {
      messages.push("Add at least one room type.");
    }

    const names = new Set<string>();

    rooms.forEach((room, index) => {
      const label = `Room type ${index + 1}`;
      const roomName = room.name.trim();
      const annualRent = Number(room.annualRent);
      const capacity = Number(room.capacity);
      const totalCount = Number(room.totalCount);
      const availableCount = Number(room.availableCount);

      if (roomName.length < 2) {
        messages.push(`${label}: enter a room type name.`);
      } else if (names.has(roomName.toLowerCase())) {
        messages.push(`${label}: room type names must be unique.`);
      }

      names.add(roomName.toLowerCase());

      if (!Number.isFinite(annualRent) || annualRent <= 0) {
        messages.push(`${label}: enter an annual rent greater than ₦0.`);
      }

      if (!Number.isInteger(capacity) || capacity < 1) {
        messages.push(`${label}: capacity must be a whole number of at least 1.`);
      }

      if (!Number.isInteger(totalCount) || totalCount < 1) {
        messages.push(`${label}: total rooms must be a whole number of at least 1.`);
      }

      if (!Number.isInteger(availableCount) || availableCount < 0) {
        messages.push(`${label}: available rooms must be 0 or more.`);
      } else if (Number.isInteger(totalCount) && availableCount > totalCount) {
        messages.push(`${label}: available rooms cannot be greater than total rooms.`);
      }

      room.fees.forEach((fee) => {
        const feeLabel = fee.label.trim();
        const amount = Number(fee.amount);

        if (!feeLabel && fee.amount !== "") {
          messages.push(`${label}: add a label for each fee amount.`);
        }

        if (feeLabel && (fee.amount === "" || !Number.isFinite(amount) || amount < 0)) {
          messages.push(`${label}: enter a valid amount for the "${feeLabel}" fee.`);
        }
      });
    });

    return { errors, messages };
  }

  function focusFirstError(errors: FieldErrors) {
    const firstField = Object.keys(errors)[0] as PropertyField | undefined;

    if (!firstField) {
      return;
    }

    window.requestAnimationFrame(() => {
      if (firstField === "universityId") {
        const universityInput = formRef.current?.querySelector<HTMLInputElement>(
          '[data-university-combobox-input="universityId"]',
        );

        universityInput?.focus({ preventScroll: true });
        universityInput?.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }

      const field = formRef.current?.elements.namedItem(firstField);

      if (
        field instanceof HTMLInputElement ||
        field instanceof HTMLTextAreaElement ||
        field instanceof HTMLSelectElement
      ) {
        field.focus({ preventScroll: true });
        field.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    });
  }

  function handleFormInput(event: React.FormEvent<HTMLFormElement>) {
    const target = event.target;

    if (
      !(target instanceof HTMLInputElement) &&
      !(target instanceof HTMLTextAreaElement) &&
      !(target instanceof HTMLSelectElement)
    ) {
      return;
    }

    const name = target.name as PropertyField;

    if (!(name in fieldErrors)) {
      return;
    }

    setFieldErrors((current) => {
      const next = { ...current };
      delete next[name];
      return next;
    });
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    const form = event.currentTarget;
    const { errors, messages } = validatePropertyForm(form);

    if (Object.keys(errors).length > 0 || messages.length > 0) {
      event.preventDefault();
      setFieldErrors(errors);
      setFormErrors(messages);
      focusFirstError(errors);
      return;
    }

    setFieldErrors({});
    setFormErrors([]);
  }

  const roomsJson = JSON.stringify(
    rooms.map((room) => ({
      name: room.name,
      annualRent: room.annualRent === "" ? null : Number(room.annualRent),
      capacity: room.capacity === "" ? null : Number(room.capacity),
      totalCount: room.totalCount === "" ? null : Number(room.totalCount),
      availableCount:
        room.availableCount === "" ? null : Number(room.availableCount),
      fees: room.fees.map((fee) => ({
        label: fee.label,
        amount: fee.amount === "" ? null : Number(fee.amount),
        required: fee.required,
      })),
    })),
  );

  const errorCount = Object.keys(fieldErrors).length + formErrors.length;

  return (
    <form
      ref={formRef}
      action={createPropertyDraft}
      onSubmit={handleSubmit}
      onInput={handleFormInput}
      noValidate
      className="space-y-8"
    >
      <input type="hidden" name="roomsJson" value={roomsJson} />

      {errorCount > 0 ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-5 py-4" role="alert">
          <p className="font-bold text-red-800">
            Please fix {errorCount === 1 ? "this issue" : "these issues"} before saving.
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-red-700">
            {Object.values(fieldErrors).map((message) => (
              <li key={message}>{message}</li>
            ))}
            {formErrors.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <section className="rounded-3xl border border-[var(--border)] bg-white p-6 sm:p-8">
        <p className="text-sm font-bold uppercase tracking-wide text-[var(--emerald)]">
          Property basics
        </p>

        <div className="mt-6 grid gap-5 sm:grid-cols-2">
          <label className="sm:col-span-2">
            <span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
              Property name
            </span>
            <input
              required
              name="name"
              type="text"
              placeholder="e.g. Victory Lodge"
              aria-invalid={Boolean(fieldErrors.name)}
              className={`w-full rounded-xl border px-4 py-3 outline-none focus:border-[var(--emerald)] ${
                fieldErrors.name ? "border-red-400 bg-red-50/40" : "border-[var(--border)]"
              }`}
            />
            <ErrorMessage message={fieldErrors.name} />
          </label>

          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
              University
            </label>
            <UniversitySearchSelect
              key={selectedUniversityId || "university-empty"}
              universities={universities}
              name="universityId"
              value={selectedUniversityId}
              valueMode="id"
              required
              ariaInvalid={Boolean(fieldErrors.universityId)}
              onValueChange={(value) => {
                setSelectedUniversityId(value);

                if (value) {
                  setFieldErrors((current) => {
                    const next = { ...current };
                    delete next.universityId;
                    return next;
                  });
                }
              }}
              placeholder="Type the university name..."
              inputClassName={`w-full rounded-xl border bg-white px-4 py-3 outline-none focus:border-[var(--emerald)] ${
                fieldErrors.universityId ? "border-red-400 bg-red-50/40" : "border-[var(--border)]"
              }`}
            />
            <ErrorMessage message={fieldErrors.universityId} />
          </div>

          <label>
            <span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
              Area / neighbourhood
            </span>
            <input
              required
              name="area"
              type="text"
              placeholder="e.g. Malete"
              aria-invalid={Boolean(fieldErrors.area)}
              className={`w-full rounded-xl border px-4 py-3 outline-none focus:border-[var(--emerald)] ${
                fieldErrors.area ? "border-red-400 bg-red-50/40" : "border-[var(--border)]"
              }`}
            />
            <ErrorMessage message={fieldErrors.area} />
          </label>

          <label className="sm:col-span-2">
            <span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
              Distance description
            </span>
            <input
              name="distanceLabel"
              type="text"
              placeholder="e.g. About 8 minutes from KWASU by bike"
              className="w-full rounded-xl border border-[var(--border)] px-4 py-3 outline-none focus:border-[var(--emerald)]"
            />
          </label>

          <label className="sm:col-span-2">
            <span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
              Property description
            </span>
            <textarea
              required
              minLength={20}
              name="description"
              rows={5}
              placeholder="Describe the accommodation, access, compound, water situation, and other useful facts."
              aria-invalid={Boolean(fieldErrors.description)}
              className={`w-full resize-y rounded-xl border px-4 py-3 outline-none focus:border-[var(--emerald)] ${
                fieldErrors.description ? "border-red-400 bg-red-50/40" : "border-[var(--border)]"
              }`}
            />
            <ErrorMessage message={fieldErrors.description} />
          </label>
        </div>
      </section>

      <section className="rounded-3xl border border-[var(--border)] bg-white p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm font-bold uppercase tracking-wide text-[var(--emerald)]">
              Room types
            </p>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--muted)]">
              Add every room type students can choose, each with its own rent,
              capacity, availability and mandatory fees.
            </p>
          </div>

          <button
            type="button"
            onClick={addRoom}
            className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-semibold text-[var(--forest)]"
          >
            + Add room type
          </button>
        </div>

        <div className="mt-6 space-y-5">
          {rooms.map((room, index) => (
            <div
              key={room.key}
              className="rounded-2xl border border-[var(--border)] bg-[var(--paper)] p-4 sm:p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm font-bold text-[var(--forest)]">
                  Room type {index + 1}
                </p>
                <button
                  type="button"
                  onClick={() => removeRoom(room.key)}
                  disabled={rooms.length === 1}
                  className="text-sm font-semibold text-red-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Remove room type
                </button>
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <label className="lg:col-span-2">
                  <span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
                    Room type name
                  </span>
                  <input
                    value={room.name}
                    onChange={(event) =>
                      updateRoom(room.key, { name: event.target.value })
                    }
                    type="text"
                    placeholder="e.g. Self-contained"
                    className="w-full rounded-xl border border-[var(--border)] bg-white px-4 py-3 outline-none focus:border-[var(--emerald)]"
                  />
                </label>

                <label>
                  <span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
                    Annual rent (₦)
                  </span>
                  <input
                    value={room.annualRent}
                    onChange={(event) =>
                      updateRoom(room.key, { annualRent: event.target.value })
                    }
                    min="1"
                    step="1"
                    type="number"
                    placeholder="250000"
                    className="w-full rounded-xl border border-[var(--border)] bg-white px-4 py-3 outline-none focus:border-[var(--emerald)]"
                  />
                </label>

                <label>
                  <span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
                    Sleeps
                  </span>
                  <input
                    value={room.capacity}
                    onChange={(event) =>
                      updateRoom(room.key, { capacity: event.target.value })
                    }
                    min="1"
                    step="1"
                    type="number"
                    className="w-full rounded-xl border border-[var(--border)] bg-white px-4 py-3 outline-none focus:border-[var(--emerald)]"
                  />
                </label>

                <div className="grid grid-cols-2 gap-3">
                  <label>
                    <span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
                      Total
                    </span>
                    <input
                      value={room.totalCount}
                      onChange={(event) =>
                        updateRoom(room.key, { totalCount: event.target.value })
                      }
                      min="1"
                      step="1"
                      type="number"
                      className="w-full rounded-xl border border-[var(--border)] bg-white px-4 py-3 outline-none focus:border-[var(--emerald)]"
                    />
                  </label>

                  <label>
                    <span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
                      Available
                    </span>
                    <input
                      value={room.availableCount}
                      onChange={(event) =>
                        updateRoom(room.key, {
                          availableCount: event.target.value,
                        })
                      }
                      min="0"
                      step="1"
                      type="number"
                      className="w-full rounded-xl border border-[var(--border)] bg-white px-4 py-3 outline-none focus:border-[var(--emerald)]"
                    />
                  </label>
                </div>
              </div>

              <div className="mt-5 rounded-xl border border-[var(--border)] bg-white p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
                      Fees for this room type
                    </p>
                    <p className="mt-1 text-xs text-[var(--muted)]">
                      Add mandatory or optional costs students should see.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => addFee(room.key)}
                    className="rounded-lg border border-[var(--border)] px-3 py-2 text-xs font-semibold text-[var(--forest)]"
                  >
                    + Add fee
                  </button>
                </div>

                <div className="mt-3 space-y-2">
                  {room.fees.map((fee) => (
                    <div
                      key={fee.key}
                      className="grid gap-2 sm:grid-cols-[1fr_0.5fr_auto_auto]"
                    >
                      <input
                        value={fee.label}
                        onChange={(event) =>
                          updateFee(room.key, fee.key, {
                            label: event.target.value,
                          })
                        }
                        type="text"
                        placeholder="e.g. Agreement / documentation"
                        className="rounded-lg border border-[var(--border)] px-3 py-2 text-sm outline-none focus:border-[var(--emerald)]"
                      />
                      <input
                        value={fee.amount}
                        onChange={(event) =>
                          updateFee(room.key, fee.key, {
                            amount: event.target.value,
                          })
                        }
                        min="0"
                        step="500"
                        type="number"
                        placeholder="15000"
                        className="rounded-lg border border-[var(--border)] px-3 py-2 text-sm outline-none focus:border-[var(--emerald)]"
                      />
                      <label className="flex items-center gap-2 text-xs font-semibold text-[var(--muted)]">
                        <input
                          checked={fee.required}
                          onChange={(event) =>
                            updateFee(room.key, fee.key, {
                              required: event.target.checked,
                            })
                          }
                          type="checkbox"
                          className="h-4 w-4"
                        />
                        Required
                      </label>
                      <button
                        type="button"
                        onClick={() => removeFee(room.key, fee.key)}
                        disabled={room.fees.length === 1}
                        className="rounded-lg px-2 py-1 text-xs font-semibold text-[var(--muted)] disabled:opacity-30"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-3xl border border-[var(--border)] bg-white p-6 sm:p-8">
        <p className="text-sm font-bold uppercase tracking-wide text-[var(--emerald)]">
          Amenities
        </p>

        <div className="mt-4 flex flex-col gap-4 rounded-2xl bg-[var(--cream)] p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="max-w-2xl text-sm leading-6 text-[var(--muted)]">
            Check whether your hostel has all the amenities listed below. If it
            does, use the button to select everything at once instead of
            clicking each amenity one by one.
          </p>

          <button
            type="button"
            onClick={toggleAllAmenities}
            className="shrink-0 rounded-xl border border-[var(--border)] bg-white px-4 py-2.5 text-sm font-bold text-[var(--forest)]"
          >
            {allAmenitiesSelected ? "Clear all amenities" : "Select all amenities"}
          </button>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {amenities.map((amenity) => (
            <label
              key={amenity.id}
              className="flex items-start gap-3 rounded-2xl bg-[var(--cream)] p-4"
            >
              <input
                type="checkbox"
                name="amenities"
                value={amenity.id}
                onChange={syncAllAmenitiesSelected}
                className="mt-1 h-4 w-4"
              />
              <span>
                <span className="block text-sm font-semibold text-[var(--forest)]">
                  {amenity.name}
                </span>
                <span className="mt-1 block text-xs capitalize text-[var(--muted)]">
                  {amenity.category}
                </span>
              </span>
            </label>
          ))}
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-[var(--forest)] p-6 text-white">
        <div>
          <p className="font-bold">
            Save as a draft
          </p>
          <p className="mt-1 text-sm text-white/65">
            This does not publish or verify the property.
          </p>
        </div>

        <button
          type="submit"
          className="rounded-xl bg-[var(--gold)] px-5 py-3 font-bold text-[var(--ink)]"
        >
          Save property draft
        </button>
      </div>
    </form>
  );
}
