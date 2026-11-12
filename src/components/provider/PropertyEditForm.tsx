"use client";

import { useState } from "react";

import { updatePropertyDraft } from "@/app/provider/properties/edit-actions";
import UniversitySearchSelect from "@/components/forms/UniversitySearchSelect";
import type { Amenity } from "@/lib/data/amenities";
import type { EditableProviderProperty } from "@/lib/data/provider-properties";
import type { University } from "@/lib/data/universities";

interface PropertyEditFormProps {
  property: EditableProviderProperty;
  universities: University[];
  amenities: Amenity[];
}

interface EditFee {
  key: string;
  label: string;
  amount: string;
  required: boolean;
}

interface EditRoom {
  key: string;
  id?: string;
  name: string;
  annualRent: string;
  capacity: string;
  totalCount: string;
  availableCount: string;
  fees: EditFee[];
}

let editKeySequence = 0;

function nextKey(prefix: string) {
  editKeySequence += 1;
  return `${prefix}-${editKeySequence}`;
}

function blankFee(): EditFee {
  return { key: nextKey("fee"), label: "", amount: "", required: true };
}

function blankRoom(): EditRoom {
  return {
    key: nextKey("room"),
    name: "",
    annualRent: "",
    capacity: "1",
    totalCount: "1",
    availableCount: "1",
    fees: [blankFee()],
  };
}

function roomsFromProperty(property: EditableProviderProperty): EditRoom[] {
  if (property.room_types.length === 0) {
    return [blankRoom()];
  }

  return property.room_types.map((room) => ({
    key: `existing-${room.id}`,
    id: room.id,
    name: room.name,
    annualRent: String(Number(room.annual_rent)),
    capacity: String(room.capacity),
    totalCount: String(room.total_count),
    availableCount: String(room.available_count),
    fees:
      room.property_fees.length > 0
        ? room.property_fees.map((fee) => ({
            key: `existing-fee-${fee.id}`,
            label: fee.label,
            amount: String(Number(fee.amount)),
            required: fee.required,
          }))
        : [blankFee()],
  }));
}

export default function PropertyEditForm({
  property,
  universities,
  amenities,
}: PropertyEditFormProps) {
  const [selectedUniversityId, setSelectedUniversityId] = useState(
    property.university_id,
  );
  const [rooms, setRooms] = useState<EditRoom[]>(() =>
    roomsFromProperty(property),
  );
  const [errors, setErrors] = useState<string[]>([]);
  const selectedAmenities = new Set(
    property.property_amenities.map((item) => item.amenity_id),
  );

  function updateRoom(key: string, patch: Partial<EditRoom>) {
    setRooms((current) =>
      current.map((room) => (room.key === key ? { ...room, ...patch } : room)),
    );
  }

  function addRoom() {
    setRooms((current) => [...current, blankRoom()]);
  }

  function removeRoom(key: string) {
    setRooms((current) => {
      const next = current.filter((room) => room.key !== key);
      return next.length > 0 ? next : [blankRoom()];
    });
  }

  function updateFee(roomKey: string, feeKey: string, patch: Partial<EditFee>) {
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
          ? { ...room, fees: [...room.fees, blankFee()] }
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
                  : [blankFee()],
            }
          : room,
      ),
    );
  }

  function validate(form: HTMLFormElement) {
    const messages: string[] = [];
    const nameField = form.elements.namedItem("name");
    const areaField = form.elements.namedItem("area");
    const descriptionField = form.elements.namedItem("description");

    if (
      !(nameField instanceof HTMLInputElement) ||
      nameField.value.trim().length < 3
    ) {
      messages.push("Enter a property name with at least 3 characters.");
    }

    if (
      !(areaField instanceof HTMLInputElement) ||
      areaField.value.trim().length < 2
    ) {
      messages.push("Enter the property area or neighbourhood.");
    }

    if (
      !(descriptionField instanceof HTMLTextAreaElement) ||
      descriptionField.value.trim().length < 20
    ) {
      messages.push("Add a clearer property description of at least 20 characters.");
    }

    if (!selectedUniversityId) {
      messages.push("Choose the university this property serves.");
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
        messages.push(`${label}: capacity must be at least 1.`);
      }

      if (!Number.isInteger(totalCount) || totalCount < 1) {
        messages.push(`${label}: total rooms must be at least 1.`);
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

        if (
          feeLabel &&
          (fee.amount === "" || !Number.isFinite(amount) || amount < 0)
        ) {
          messages.push(`${label}: enter a valid amount for the "${feeLabel}" fee.`);
        }
      });
    });

    return messages;
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    const messages = validate(event.currentTarget);

    if (messages.length > 0) {
      event.preventDefault();
      setErrors(messages);
      return;
    }

    setErrors([]);
  }

  const roomsJson = JSON.stringify(
    rooms.map((room) => ({
      id: room.id ?? null,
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

  const isPublished = property.publication_status === "published";

  return (
    <form action={updatePropertyDraft} onSubmit={handleSubmit} className="space-y-8">
      <input type="hidden" name="propertyId" value={property.id} />
      <input type="hidden" name="roomsJson" value={roomsJson} />

      {errors.length > 0 ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-5 py-4" role="alert">
          <p className="font-bold text-red-800">
            Please fix {errors.length === 1 ? "this issue" : "these issues"} before saving.
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-red-700">
            {errors.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <section className="rounded-3xl border border-[var(--border)] bg-white p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm font-bold uppercase tracking-wide text-[var(--emerald)]">
              Property basics
            </p>
            <h2 className="mt-2 text-2xl font-bold text-[var(--forest)]">
              Edit listing details
            </h2>
          </div>
          <span className="rounded-full bg-[var(--cream)] px-3 py-1 text-xs font-bold capitalize text-[var(--forest)]">
            {property.publication_status.replaceAll("_", " ")}
          </span>
        </div>

        {isPublished ? (
          <p className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900">
            This listing is live. Detail, room and fee changes appear in the
            marketplace immediately. Photos cannot be added or removed while a
            listing is published, but the cover photo can still be changed.
          </p>
        ) : null}

        <div className="mt-6 grid gap-5 sm:grid-cols-2">
          <label className="sm:col-span-2">
            <span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
              Property name
            </span>
            <input
              required
              minLength={3}
              name="name"
              type="text"
              defaultValue={property.name}
              className="w-full rounded-xl border border-[var(--border)] px-4 py-3 outline-none focus:border-[var(--emerald)]"
            />
          </label>

          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
              University
            </label>
            <UniversitySearchSelect
              key={selectedUniversityId}
              universities={universities}
              name="universityId"
              value={selectedUniversityId}
              valueMode="id"
              required
              onValueChange={setSelectedUniversityId}
              placeholder="Type the university name..."
              inputClassName="w-full rounded-xl border border-[var(--border)] bg-white px-4 py-3 outline-none focus:border-[var(--emerald)]"
            />
          </div>

          <label>
            <span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
              Area / neighbourhood
            </span>
            <input
              required
              minLength={2}
              name="area"
              type="text"
              defaultValue={property.area}
              className="w-full rounded-xl border border-[var(--border)] px-4 py-3 outline-none focus:border-[var(--emerald)]"
            />
          </label>

          <label className="sm:col-span-2">
            <span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
              Distance description
            </span>
            <input
              name="distanceLabel"
              type="text"
              defaultValue={property.distance_label ?? ""}
              placeholder="e.g. About 8 minutes from campus by bike"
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
              rows={6}
              defaultValue={property.description}
              className="w-full resize-y rounded-xl border border-[var(--border)] px-4 py-3 outline-none focus:border-[var(--emerald)]"
            />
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
              Students see every room type with its own rent, capacity,
              availability and fee breakdown. Removing a room type also removes
              its fees.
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
                <div>
                  <p className="text-sm font-bold text-[var(--forest)]">
                    Room type {index + 1}
                    {room.id ? null : (
                      <span className="ml-2 rounded-full bg-[var(--gold)]/30 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[var(--ink)]">
                        New
                      </span>
                    )}
                  </p>
                  {room.id ? (
                    <p className="mt-1 text-xs text-[var(--muted)]">
                      Existing room type. Removing it may be blocked if a student
                      inspection or payment still references it.
                    </p>
                  ) : null}
                </div>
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
                  <p className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">
                    Fees for this room type
                  </p>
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
          Facilities and amenities
        </p>
        <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
          Select only facilities that are genuinely available at the property.
        </p>

        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {amenities.map((amenity) => (
            <label
              key={amenity.id}
              className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[var(--border)] p-4"
            >
              <input
                type="checkbox"
                name="amenities"
                value={amenity.id}
                defaultChecked={selectedAmenities.has(amenity.id)}
                className="mt-1"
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

      <div className="sticky bottom-4 z-20 flex flex-col gap-3 rounded-2xl border border-[var(--border)] bg-white/95 p-4 shadow-xl shadow-black/5 backdrop-blur sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm leading-6 text-[var(--muted)]">
          {isPublished
            ? "Save your changes to update the live listing immediately."
            : "Save your changes, review your photos, then resubmit when the listing is ready."}
        </p>
        <button className="rounded-xl bg-[var(--forest)] px-6 py-3 text-sm font-bold text-white transition hover:bg-[var(--emerald)]">
          Save changes
        </button>
      </div>
    </form>
  );
}
