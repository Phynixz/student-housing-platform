import AdminStatus from "@/components/admin/AdminStatus";
import AdminActionFeedback from "@/components/admin/AdminActionFeedback";
import { requireAdmin } from "@/lib/data/admin";
import AdminPageHeading from "@/components/admin/AdminPageHeading";
import ActionSubmitButton from "@/components/ui/ActionSubmitButton";
import AdminDataUnavailable from "@/components/admin/AdminDataUnavailable";
import {
  createAcademicSession,
  createInstitution,
  registerPhysicalRoom,
  setAcademicSessionStatus,
  setPhysicalRoomStatus,
  updatePhysicalRoomOccupancy,
} from "@/app/admin/inventory/actions";
import { getAdminInventory } from "@/lib/data/admin-inventory";
import { isSupabaseSecretKeyConfigured } from "@/lib/supabase/secret-rest";

interface AdminInventoryContentProps {
  searchParams: Promise<{
    propertyId?: string;
    roomTypeId?: string;
    message?: string;
    error?: string;
    feedbackSection?: string;
  }>;
}

const fieldClassName =
  "mt-1.5 w-full rounded-lg border border-[var(--border)] bg-white px-3 py-2.5 text-sm text-[var(--forest)] shadow-sm outline-none transition focus:border-[var(--emerald)] focus:ring-2 focus:ring-[var(--emerald)]/15";

const buttonClassName =
  "inline-flex min-h-10 items-center justify-center rounded-lg border border-[var(--forest)] bg-[var(--forest)] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[var(--emerald)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)]";

const statusClassNames: Record<string, string> = {
  draft: "border-slate-200 bg-slate-50 text-slate-700",
  open: "border-emerald-200 bg-emerald-50 text-emerald-800",
  closed: "border-amber-200 bg-amber-50 text-amber-900",
  archived: "border-stone-200 bg-stone-100 text-stone-700",
  available: "border-emerald-200 bg-emerald-50 text-emerald-800",
  maintenance: "border-amber-200 bg-amber-50 text-amber-900",
  inactive: "border-stone-200 bg-stone-100 text-stone-700",
};

function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold capitalize ${
        statusClassNames[status] ??
        "border-[var(--border)] bg-white text-[var(--muted)]"
      }`}
    >
      {status.replaceAll("_", " ")}
    </span>
  );
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${value}T00:00:00Z`));
}

export default async function AdminInventoryContent({
  searchParams,
}: AdminInventoryContentProps) {
  await requireAdmin("/admin/inventory");

  if (!isSupabaseSecretKeyConfigured()) {
    return <AdminDataUnavailable section="Academic sessions and rooms" />;
  }

  const [inventory, params] = await Promise.all([
    getAdminInventory(),
    searchParams,
  ]);
  const approvedProperties = inventory.properties.filter(
    (property) =>
      property.publication_status === "published" &&
      property.verification_status === "verified",
  );
  const propertyId = inventory.properties.some(
    (property) => property.id === params.propertyId,
  )
    ? params.propertyId!
    : "";
  const visibleRoomTypes = propertyId
    ? inventory.roomTypes.filter(
        (roomType) => roomType.property_id === propertyId,
      )
    : inventory.roomTypes;
  const roomTypeId = visibleRoomTypes.some(
    (roomType) => roomType.id === params.roomTypeId,
  )
    ? params.roomTypeId!
    : "";
  const visibleRooms = inventory.rooms.filter(
    (room) =>
      (!propertyId || room.property_id === propertyId) &&
      (!roomTypeId || room.room_type_id === roomTypeId),
  );
  const unverifiedRooms = visibleRooms.filter(
    (room) => room.capacity_verified_at === null,
  );
  const propertyById = new Map(
    inventory.properties.map((property) => [property.id, property]),
  );
  const roomTypeById = new Map(
    inventory.roomTypes.map((roomType) => [roomType.id, roomType]),
  );
  const universityById = new Map(
    inventory.universities.map((university) => [university.id, university]),
  );

  return (
    <div className="admin-page">
      <AdminPageHeading title="Sessions & rooms" shortcuts={[
        { href: "#sessions", label: "Academic sessions", count: inventory.sessions.length },
        { href: "#rooms", label: "Room register", count: inventory.rooms.length },
        { href: "#register-room", label: "Register a room" },
        { href: "#capacity-checks", label: "Verify capacity", count: unverifiedRooms.length },
      ]}>
        Set accommodation dates and maintain the agency&apos;s physical room register.
      </AdminPageHeading>


      {params.feedbackSection !== "rooms" ? <AdminActionFeedback message={params.message} error={params.error} /> : null}

      <section
        id="sessions"
        aria-labelledby="sessions-heading"
        className="grid gap-8 border-b border-[var(--border)] py-9 lg:grid-cols-[minmax(0,1.35fr)_minmax(18rem,0.65fr)]"
      >
        <div>
          <div className="flex items-baseline justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--muted)]">
                Academic calendar
              </p>
              <h2
                id="sessions-heading"
                className="mt-1 text-xl font-bold text-[var(--forest)]"
              >
                Sessions by institution
              </h2>
            </div>
          </div>

          {inventory.sessions.length === 0 ? (
            <p className="mt-5 border-y border-dashed border-[var(--border)] py-6 text-sm leading-6 text-[var(--muted)]">
              No academic sessions yet. Create a draft session for an
              institution to begin.
            </p>
          ) : (
            <ul className="mt-5 divide-y divide-[var(--border)] border-y border-[var(--border)]">
              {inventory.sessions.map((session) => {
                const university = universityById.get(session.university_id);
                return (
                  <li
                    key={session.id}
                    className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h3 className="font-semibold text-[var(--forest)]">
                          {session.name}
                        </h3>
                        <StatusBadge status={session.status} />
                      </div>
                      <p className="mt-1 text-sm text-[var(--muted)]">
                        {university
                          ? `${university.name} · ${university.city}`
                          : "Institution unavailable"}
                      </p>
                      <p className="mt-1 text-xs tabular-nums text-[var(--muted)]">
                        {formatDate(session.starts_on)} –{" "}
                        {formatDate(session.ends_on)}
                      </p>
                    </div>
                    {session.status === "archived" ? (
                      <span className="text-xs font-medium text-[var(--muted)]">
                        Archived
                      </span>
                    ) : (
                      <form
                        action={setAcademicSessionStatus}
                        className="shrink-0"
                      >
                        <input
                          type="hidden"
                          name="sessionId"
                          value={session.id}
                        />
                        <input
                          type="hidden"
                          name="status"
                          value={session.status === "open" ? "closed" : "open"}
                        />
                        <ActionSubmitButton
                          pendingText="Saving…"
                          className="rounded-lg border border-[var(--border)] bg-white px-3.5 py-2 text-sm font-semibold text-[var(--forest)] transition hover:border-[var(--emerald)] hover:text-[var(--emerald)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)]"
                        >
                          {session.status === "open" ? "Deactivate" : "Activate"}
                        </ActionSubmitButton>
                      </form>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="space-y-4">
        <form
          action={createAcademicSession}
          className="admin-card h-fit p-5"
        >
          <h3 className="font-bold text-[var(--forest)]">
            Create an academic session
          </h3>
          <p className="mt-1 text-sm leading-5 text-[var(--muted)]">
            New sessions start as drafts. Dates for the same institution cannot
            overlap.
          </p>
          <label className="mt-4 block text-sm font-semibold text-[var(--forest)]">
            Institution
            <select
              name="universityId"
              required
              defaultValue=""
              className={fieldClassName}
            >
              <option value="" disabled>
                Select an institution
              </option>
              {inventory.universities.map((university) => (
                <option key={university.id} value={university.id}>
                  {university.name} · {university.city}
                </option>
              ))}
            </select>
          </label>
          <label className="mt-3 block text-sm font-semibold text-[var(--forest)]">
            Session name
            <input
              name="name"
              required
              maxLength={120}
              placeholder="2026 / 2027 academic year"
              className={fieldClassName}
            />
          </label>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="block text-sm font-semibold text-[var(--forest)]">
              Starts on
              <input
                name="startsOn"
                type="date"
                required
                className={fieldClassName}
              />
            </label>
            <label className="block text-sm font-semibold text-[var(--forest)]">
              Ends on
              <input
                name="endsOn"
                type="date"
                required
                className={fieldClassName}
              />
            </label>
          </div>
          <button
            type="submit"
            disabled={inventory.universities.length === 0}
            className={`${buttonClassName} mt-5 w-full disabled:cursor-not-allowed disabled:opacity-50`}
          >
            Create draft session
          </button>
          {inventory.universities.length === 0 ? (
            <p className="mt-2 text-xs leading-5 text-amber-800">
              Add an institution before creating an academic session.
            </p>
          ) : null}
        </form>
        <details className="admin-card p-5">
          <summary className="cursor-pointer font-bold text-[var(--forest)]">Add an institution</summary>
          <form action={createInstitution} className="mt-4">
            <label className="block text-sm font-semibold text-[var(--forest)]">
              Institution name
              <input name="institutionName" required maxLength={120} className={fieldClassName} />
            </label>
            <label className="mt-3 block text-sm font-semibold text-[var(--forest)]">
              City
              <input name="city" required maxLength={120} className={fieldClassName} />
            </label>
            <label className="mt-3 block text-sm font-semibold text-[var(--forest)]">
              State
              <input name="state" required maxLength={120} className={fieldClassName} />
            </label>
            <ActionSubmitButton className={`${buttonClassName} mt-5 w-full`} pendingText="Adding institution…">
              Add institution
            </ActionSubmitButton>
          </form>
        </details>
        </div>
      </section>

      <section
        id="rooms"
        aria-labelledby="rooms-heading"
        className="py-9"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--muted)]">
              Physical inventory
            </p>
            <h2
              id="rooms-heading"
              className="mt-1 text-xl font-bold text-[var(--forest)]"
            >
              Registered rooms
            </h2>
            <p className="mt-1 text-sm leading-6 text-[var(--muted)]">
              Rooms can only be added to an approved property and its existing
              room types.
            </p>
          </div>
          <p className="text-xs text-[var(--muted)]">
            Existing rooms remain unavailable for booking until their physical
            occupancy is verified.
          </p>
        </div>

        {params.feedbackSection === "rooms" ? <AdminActionFeedback message={params.message} error={params.error} /> : null}

        <div className="mt-5 grid min-w-0 gap-6">
          <div className="min-w-0">
            <form
              method="get"
              action="/admin/inventory#rooms"
              className="admin-card mb-3 grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]"
            >
              <label className="block text-sm font-semibold text-[var(--forest)]">
                Property
                <select
                  name="propertyId"
                  defaultValue={propertyId}
                  className={fieldClassName}
                >
                  <option value="">All properties</option>
                  {inventory.properties.map((property) => (
                    <option key={property.id} value={property.id}>
                      {property.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-sm font-semibold text-[var(--forest)]">
                Room type
                <select
                  name="roomTypeId"
                  defaultValue={roomTypeId}
                  className={fieldClassName}
                >
                  <option value="">All room types</option>
                  {visibleRoomTypes.map((roomType) => (
                    <option key={roomType.id} value={roomType.id}>
                      {roomType.name}
                      {!propertyId
                        ? ` · ${propertyById.get(roomType.property_id)?.name ?? "Property"}`
                        : ""}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="submit"
                className={`${buttonClassName} self-end`}
              >
                Apply filters
              </button>
            </form>

            {visibleRooms.length === 0 ? (
              <p className="border-b border-dashed border-[var(--border)] py-7 text-sm leading-6 text-[var(--muted)]">
                {inventory.properties.length === 0
                  ? "There are no approved properties with verified listings yet."
                  : inventory.rooms.length === 0
                    ? "No physical rooms are registered yet. Add the first room using an approved property room type."
                    : "No registered rooms match these filters."}
              </p>
            ) : (
              <div className="admin-card overflow-x-auto" tabIndex={0} role="region" aria-label="Registered rooms table">
                <table className="w-full min-w-[52rem] border-b border-[var(--border)] text-left text-sm">
                  <thead className="bg-[var(--cream)]">
                    <tr className="border-b border-[var(--border)] text-xs uppercase tracking-wide text-[var(--muted)]">
                      <th scope="col" className="py-3 pl-4 pr-4 font-semibold">
                        Room
                      </th>
                      <th scope="col" className="py-3 pr-4 font-semibold">
                        Property
                      </th>
                      <th scope="col" className="py-3 pr-4 font-semibold">
                        Room type
                      </th>
                      <th scope="col" className="py-3 pr-4 font-semibold">
                        Occupancy
                      </th>
                      <th scope="col" className="py-3 pr-4 font-semibold">
                        Capacity check
                      </th>
                      <th scope="col" className="py-3 pr-4 font-semibold">
                        Features
                      </th>
                      <th scope="col" className="py-3 pr-4 font-semibold">
                        Status
                      </th>
                      <th scope="col" className="py-3 font-semibold">
                        Change status
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {visibleRooms.map((room) => (
                      <tr key={room.id}>
                        <th
                          scope="row"
                          className="py-3 pl-4 pr-4 font-semibold text-[var(--forest)]"
                        >
                          {room.room_code}
                        </th>
                        <td className="py-3 pr-4 text-[var(--muted)]">
                          {propertyById.get(room.property_id)?.name ??
                            "Unavailable property"}
                        </td>
                        <td className="py-3 pr-4 text-[var(--muted)]">
                          {roomTypeById.get(room.room_type_id)?.name ??
                            "Unavailable room type"}
                        </td>
                        <td className="py-3 pr-4 text-[var(--muted)]">
                          {room.capacity_verified_at
                            ? `${room.occupancy_arrangement} · ${room.max_occupancy} occupant${room.max_occupancy === 1 ? "" : "s"}`
                            : "Capacity not recorded"}
                        </td>
                        <td className="py-3 pr-4">
                          <AdminStatus tone={room.capacity_verified_at ? "positive" : "pending"}>
                            {room.capacity_verified_at ? "Verified" : "Needs verification"}
                          </AdminStatus>
                        </td>
                        <td className="py-3 pr-4 text-[var(--muted)]">
                          {room.feature_keys.length > 0
                            ? room.feature_keys
                                .map(
                                  (key) =>
                                    inventory.features.find(
                                      (feature) => feature.feature_key === key,
                                    )?.display_name ?? key,
                                )
                                .join(", ")
                            : "—"}
                        </td>
                        <td className="py-3 pr-4">
                          <StatusBadge status={room.operational_status} />
                        </td>
                        <td className="py-3">
                          <form
                            action={setPhysicalRoomStatus}
                            className="flex items-center gap-2"
                          >
                            <input
                              type="hidden"
                              name="roomId"
                              value={room.id}
                            />
                            <select
                              name="operationalStatus"
                              aria-label={`New status for room ${room.room_code}`}
                              defaultValue={room.operational_status}
                              className="min-h-9 rounded-lg border border-[var(--border)] bg-white px-2 text-xs text-[var(--forest)] outline-none focus:border-[var(--emerald)] focus:ring-2 focus:ring-[var(--emerald)]/15"
                            >
                              <option value="available">Available</option>
                              <option value="maintenance">Maintenance</option>
                              <option value="inactive">Inactive</option>
                            </select>
                            <ActionSubmitButton
                              pendingText="Saving…"
                              className="min-h-9 rounded-lg border border-[var(--border)] bg-white px-2.5 text-xs font-semibold text-[var(--forest)] transition hover:border-[var(--emerald)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)]"
                            >
                              Save
                            </ActionSubmitButton>
                          </form>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="grid content-start items-start gap-5 md:grid-cols-2">
            <form
              action={registerPhysicalRoom}
              id="register-room"
              className="admin-card h-fit p-5"
            >
              <h3 className="font-bold text-[var(--forest)]">
                Register a physical room
              </h3>
              <p className="mt-1 text-sm leading-5 text-[var(--muted)]">
                Add only real rooms. Room counts or landlord proposals are not
                converted into inventory.
              </p>
              <label className="mt-4 block text-sm font-semibold text-[var(--forest)]">
                Approved property and room type
                <select
                  name="roomTypeId"
                  required
                  defaultValue=""
                  className={fieldClassName}
                >
                  <option value="" disabled>
                    Select a room type
                  </option>
                  {approvedProperties.map((property) => {
                    const propertyTypes = inventory.roomTypes.filter(
                      (roomType) => roomType.property_id === property.id,
                    );
                    return propertyTypes.map((roomType) => (
                      <option key={roomType.id} value={roomType.id}>
                        {property.name} · {roomType.name}
                      </option>
                    ));
                  })}
                </select>
              </label>
              <label className="mt-3 block text-sm font-semibold text-[var(--forest)]">
                Room identifier
                <input
                  name="roomCode"
                  required
                  maxLength={80}
                  placeholder="e.g. Block A · Room 12"
                  className={fieldClassName}
                />
              </label>
              <label className="mt-3 block text-sm font-semibold text-[var(--forest)]">
                Occupancy arrangement
                <select
                  name="occupancyArrangement"
                  defaultValue="private"
                  className={fieldClassName}
                >
                  <option value="private">Private · one occupant</option>
                  <option value="shared">Shared · multiple occupants</option>
                </select>
              </label>
              <label className="mt-3 block text-sm font-semibold text-[var(--forest)]">
                Verified maximum occupancy
                <input
                  name="maxOccupancy"
                  type="number"
                  min="1"
                  step="1"
                  required
                  defaultValue="1"
                  className={fieldClassName}
                />
              </label>
              <label className="mt-3 block text-sm font-semibold text-[var(--forest)]">
                Initial status
                <select
                  name="operationalStatus"
                  defaultValue="available"
                  className={fieldClassName}
                >
                  <option value="available">Available</option>
                  <option value="maintenance">Maintenance</option>
                  <option value="inactive">Inactive</option>
                </select>
              </label>
              {inventory.features.length > 0 ? (
                <fieldset className="mt-4">
                  <legend className="text-sm font-semibold text-[var(--forest)]">
                    Room features
                  </legend>
                  <div className="mt-2 grid gap-2">
                    {inventory.features.map((feature) => (
                      <label
                        key={feature.feature_key}
                        className="flex items-center gap-2 text-sm text-[var(--muted)]"
                      >
                        <input
                          type="checkbox"
                          name="featureKeys"
                          value={feature.feature_key}
                          className="h-4 w-4 accent-[var(--emerald)]"
                        />
                        {feature.display_name}
                      </label>
                    ))}
                  </div>
                </fieldset>
              ) : null}
              <button
                type="submit"
                disabled={
                  approvedProperties.length === 0 ||
                  !inventory.roomTypes.some((roomType) =>
                    approvedProperties.some(
                      (property) => property.id === roomType.property_id,
                    ),
                  )
                }
                className={`${buttonClassName} mt-5 w-full disabled:cursor-not-allowed disabled:opacity-50`}
              >
                Register verified room
              </button>
              {approvedProperties.length === 0 ? (
                <p className="mt-2 text-xs leading-5 text-amber-800">
                  There are no approved properties available for room registration.
                </p>
              ) : null}
              {approvedProperties.length > 0 &&
              !inventory.roomTypes.some((roomType) =>
                approvedProperties.some(
                  (property) => property.id === roomType.property_id,
                ),
              ) ? (
                <p className="mt-2 text-xs leading-5 text-amber-800">
                  No room types are registered for approved properties yet.
                </p>
              ) : null}
            </form>

            {unverifiedRooms.length > 0 ? (
              <form
                action={updatePhysicalRoomOccupancy}
                id="capacity-checks"
                className="admin-card h-fit p-5"
              >
                <h3 className="font-bold text-[var(--forest)]">
                  Verify an existing room
                </h3>
                <p className="mt-1 text-sm leading-5 text-[var(--muted)]">
                  Existing room records have no assumed capacity and stay
                  unavailable until verified here.
                </p>
                <label className="mt-4 block text-sm font-semibold text-[var(--forest)]">
                  Physical room
                  <select
                    name="roomId"
                    required
                    defaultValue=""
                    className={fieldClassName}
                  >
                    <option value="" disabled>
                      Select an unverified room
                    </option>
                    {unverifiedRooms.map((room) => (
                      <option key={room.id} value={room.id}>
                        {propertyById.get(room.property_id)?.name ?? "Property"}{" "}
                        · {room.room_code}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="mt-3 block text-sm font-semibold text-[var(--forest)]">
                  Occupancy arrangement
                  <select
                    name="occupancyArrangement"
                    defaultValue="private"
                    className={fieldClassName}
                  >
                    <option value="private">Private · one occupant</option>
                    <option value="shared">Shared · multiple occupants</option>
                  </select>
                </label>
                <label className="mt-3 block text-sm font-semibold text-[var(--forest)]">
                  Verified maximum occupancy
                  <input
                    name="maxOccupancy"
                    type="number"
                    min="1"
                    step="1"
                    required
                    defaultValue="1"
                    className={fieldClassName}
                  />
                </label>
                {inventory.features.length > 0 ? (
                  <fieldset className="mt-4">
                    <legend className="text-sm font-semibold text-[var(--forest)]">
                      Room features
                    </legend>
                    <div className="mt-2 grid gap-2">
                      {inventory.features.map((feature) => (
                        <label
                          key={feature.feature_key}
                          className="flex items-center gap-2 text-sm text-[var(--muted)]"
                        >
                          <input
                            type="checkbox"
                            name="featureKeys"
                            value={feature.feature_key}
                            className="h-4 w-4 accent-[var(--emerald)]"
                          />
                          {feature.display_name}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                ) : null}
                <button
                  type="submit"
                  className={`${buttonClassName} mt-5 w-full`}
                >
                  Verify room occupancy
                </button>
              </form>
            ) : (
              <div id="capacity-checks" className="admin-card p-5">
                <h3 className="font-bold">Room capacity checks</h3>
                <p className="mt-1 text-sm text-[var(--muted)]">No rooms in this view need capacity verification.</p>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
