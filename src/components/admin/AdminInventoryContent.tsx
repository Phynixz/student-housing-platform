import AdminStatus from "@/components/admin/AdminStatus";
import AdminRecordTable from "@/components/admin/AdminRecordTable";
import AdminRoomCapacityFields from "@/components/admin/AdminRoomCapacityFields";
import AdminRoomManagement from "@/components/admin/AdminRoomManagement";
import AdminActionFeedback from "@/components/admin/AdminActionFeedback";
import { requireAdmin } from "@/lib/data/admin";
import AdminPageHeading from "@/components/admin/AdminPageHeading";
import ActionSubmitButton from "@/components/ui/ActionSubmitButton";
import AdminDataUnavailable from "@/components/admin/AdminDataUnavailable";
import {
  createAcademicSession,
  createInstitution,
  registerPhysicalRoom,
  registerProposedRoomRange,
  setAcademicSessionStatus,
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
  "mt-1.5 min-h-11 w-full min-w-0 rounded-lg border border-[var(--control-border)] bg-white px-3 py-2.5 text-sm text-[var(--forest)] shadow-sm outline-none transition focus:border-[var(--emerald)] focus:ring-2 focus:ring-[var(--emerald)]/15";

const buttonClassName =
  "inline-flex min-h-11 items-center justify-center rounded-lg border border-[var(--forest)] bg-[var(--forest)] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[var(--emerald)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)]";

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
        { href: "#capacity-checks", label: "Capacity checks", count: unverifiedRooms.length },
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
        <details className="admin-card group px-4 sm:px-5">
          <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 font-semibold text-[var(--forest)] [&::-webkit-details-marker]:hidden">
            Add an institution
            <span aria-hidden="true" className="text-lg text-[var(--admin-action)] group-open:rotate-45">+</span>
          </summary>
          <form action={createInstitution} className="border-t border-[var(--border)] pb-4 pt-4">
            <label className="block text-sm font-semibold text-[var(--forest)]">
              Institution name
              <input name="institutionName" required maxLength={120} className={fieldClassName} />
            </label>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="min-w-0 text-sm font-semibold text-[var(--forest)]">
                City
                <input name="city" required maxLength={120} className={fieldClassName} />
              </label>
              <label className="min-w-0 text-sm font-semibold text-[var(--forest)]">
                State
                <input name="state" required maxLength={120} className={fieldClassName} />
              </label>
            </div>
            <ActionSubmitButton className={`${buttonClassName} mt-5 w-full`} pendingText="Adding institution…">
              Add institution
            </ActionSubmitButton>
          </form>
        </details>
        </div>
      </section>

      <section id="rooms" aria-labelledby="rooms-heading" className="space-y-5 py-9">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="rooms-heading" className="font-serif text-2xl text-[var(--forest)] sm:text-3xl">Physical room register</h2>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-[var(--muted)]">
              Verify a room’s maximum occupancy or take an individual room out of service.
            </p>
          </div>
          <a href="#register-room" className="admin-row-action">Register a room</a>
        </div>

        {params.feedbackSection === "rooms" ? <AdminActionFeedback message={params.message} error={params.error} /> : null}

        <div id="capacity-checks" className="grid scroll-mt-24 grid-cols-3 divide-x divide-[var(--border)] rounded-lg border border-[var(--border)] bg-white">
          {[
            { label: "Registered", count: visibleRooms.length },
            { label: "Verified capacity", count: visibleRooms.length - unverifiedRooms.length },
            { label: "Needs verification", count: unverifiedRooms.length },
          ].map(({ label, count }) => (
            <div key={label} className="min-w-0 px-2 py-3 sm:px-4">
              <p className="text-lg font-semibold tabular-nums text-[var(--forest)] sm:text-2xl">{count}</p>
              <p className="text-xs leading-tight text-[var(--muted)]">{label}</p>
            </div>
          ))}
        </div>

        <form method="get" action="/admin/inventory#rooms" className="admin-card grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
          <label className="min-w-0 text-sm font-semibold">
            Property
            <select name="propertyId" defaultValue={propertyId} className={fieldClassName}>
              <option value="">All properties</option>
              {inventory.properties.map((property) => <option key={property.id} value={property.id}>{property.name}</option>)}
            </select>
          </label>
          <label className="min-w-0 text-sm font-semibold">
            Room type
            <select name="roomTypeId" defaultValue={roomTypeId} className={fieldClassName}>
              <option value="">All room types</option>
              {visibleRoomTypes.map((roomType) => (
                <option key={roomType.id} value={roomType.id}>
                  {roomType.name}{!propertyId ? " · " + (propertyById.get(roomType.property_id)?.name ?? "Property") : ""}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="admin-row-action self-end justify-center">Apply filters</button>
        </form>

        <AdminRecordTable
          key={propertyId + ":" + roomTypeId}
          label="Registered rooms table"
          columns={["Room", "Room type", "Verified capacity", "Room status"]}
          searchLabel="Search rooms"
          filterLabel="Capacity verification"
          filters={[
            { value: "unverified", label: "Needs verification" },
            { value: "verified", label: "Verified" },
          ]}
          empty={inventory.rooms.length ? "No registered rooms match these filters." : "No physical rooms are registered yet."}
          workspace
          workspaceLabels={{ open: "Manage room", back: "Back to rooms" }}
          records={visibleRooms.map((room) => {
            const propertyName = propertyById.get(room.property_id)?.name ?? "Unavailable property";
            const roomTypeName = roomTypeById.get(room.room_type_id)?.name ?? "Unavailable room type";
            const status = room.capacity_verified_at ? "verified" : "unverified";
            return {
              id: room.id,
              title: room.room_code,
              status,
              searchable: [room.room_code, propertyName, roomTypeName].join(" "),
              cells: [
                <span key="room">{room.room_code}<small>{propertyName}</small></span>,
                roomTypeName,
                status === "verified"
                  ? <span key="capacity" className="capitalize">{room.occupancy_arrangement}<small>{room.max_occupancy} {room.max_occupancy === 1 ? "occupant" : "occupants"}</small></span>
                  : <AdminStatus key="capacity" tone="pending">Needs verification</AdminStatus>,
                <StatusBadge key="status" status={room.operational_status} />,
              ],
              detail: <AdminRoomManagement room={room} propertyName={propertyName} roomTypeName={roomTypeName} features={inventory.features} fieldClassName={fieldClassName} buttonClassName={buttonClassName} />,
            };
          })}
        />

        {!inventory.roomProposals.available ? (
          <p role="status" className="text-sm text-amber-800">Landlord room proposals are unavailable until the database update is installed. Individual room registration is still available.</p>
        ) : null}
        {inventory.roomProposals.submissions.length > 0 ? (
          <section aria-labelledby="proposed-room-ranges" className="space-y-4">
            <div>
              <h3 id="proposed-room-ranges" className="font-serif text-2xl text-[var(--forest)]">Landlord room proposals</h3>
              <p className="mt-1 text-sm text-[var(--muted)]">Confirm the rooms and their shared capacity before registering a range.</p>
            </div>
            {inventory.roomProposals.submissions.flatMap((submission) => {
              const property = approvedProperties.find((item) => item.id === submission.property_id);
              if (!property || (propertyId && property.id !== propertyId)) return [];
              const types = inventory.roomTypes.filter((type) => type.property_id === property.id);
              const registered = new Set(inventory.rooms.filter((room) => room.property_id === property.id).map((room) => room.room_code.toLowerCase()));
              return submission.proposed_room_ranges.map((range, index) => {
                const first = range.prefix + String(range.start).padStart(range.width, "0");
                const last = range.prefix + String(range.end).padStart(range.width, "0");
                const conflicts = Array.from({ length: range.end - range.start + 1 }, (_, offset) =>
                  (range.prefix + String(range.start + offset).padStart(range.width, "0")).toLowerCase(),
                ).some((code) => registered.has(code));
                return (
                  <form key={`${submission.id}:${index}`} action={registerProposedRoomRange} className="admin-card max-w-2xl space-y-3 p-5">
                    <input type="hidden" name="submissionId" value={submission.id} />
                    <input type="hidden" name="rangeIndex" value={index} />
                    <div>
                      <h4 className="font-semibold">{property.name}: {first}–{last}</h4>
                      <p className="text-sm text-[var(--muted)]">{range.end - range.start + 1} proposed rooms. Every room in this range will receive the capacity and features below.</p>
                    </div>
                    <label className="block text-sm font-semibold">Approved room type
                      <select name="roomTypeId" required defaultValue="" className={fieldClassName}>
                        <option value="" disabled>Select a room type</option>
                        {types.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}
                      </select>
                    </label>
                    <AdminRoomCapacityFields fieldClassName={fieldClassName} />
                    {inventory.features.length ? (
                      <fieldset>
                        <legend className="text-sm font-semibold">Features for every room</legend>
                        <div className="grid gap-2 sm:grid-cols-2">
                          {inventory.features.map((feature) => (
                            <label key={feature.feature_key} className="flex min-h-11 items-center gap-2 text-sm">
                              <input type="checkbox" name="featureKeys" value={feature.feature_key} />{feature.display_name}
                            </label>
                          ))}
                        </div>
                      </fieldset>
                    ) : null}
                    {conflicts ? <p role="status" className="text-sm text-amber-800">Some identifiers are already registered. Register any remaining rooms individually.</p> : null}
                    <ActionSubmitButton pendingText="Registering rooms…" disabled={conflicts} className={buttonClassName}>Confirm and register rooms</ActionSubmitButton>
                  </form>
                );
              });
            })}
          </section>
        ) : null}

        <form
          action={registerPhysicalRoom}
          id="register-room"
          className="admin-card max-w-2xl scroll-mt-24 p-5"
        >
          <h3 className="font-serif text-2xl text-[var(--forest)]">
            Register a physical room
          </h3>
          <p className="mt-1 text-sm leading-5 text-[var(--muted)]">
            Register each physical room individually after confirming its location and capacity.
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
          <div className="mt-3">
            <AdminRoomCapacityFields fieldClassName={fieldClassName} />
          </div>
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
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {inventory.features.map((feature) => (
                  <label
                    key={feature.feature_key}
                    className="flex min-h-11 items-center gap-2 text-sm text-[var(--muted)]"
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
          <ActionSubmitButton
            pendingText="Registering room…"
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
          </ActionSubmitButton>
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
      </section>
    </div>
  );
}
