import AdminStatus from "@/components/admin/AdminStatus";
import Link from "next/link";
import AdminRecordTable from "@/components/admin/AdminRecordTable";
import AdminRoomCapacityFields from "@/components/admin/AdminRoomCapacityFields";
import AdminRoomManagement from "@/components/admin/AdminRoomManagement";
import AdminBulkRoomForm from "@/components/admin/AdminBulkRoomForm";
import AdminActionFeedback from "@/components/admin/AdminActionFeedback";
import { requireAdmin } from "@/lib/data/admin";
import AdminPageHeading from "@/components/admin/AdminPageHeading";
import ActionSubmitButton from "@/components/ui/ActionSubmitButton";
import AdminDataUnavailable from "@/components/admin/AdminDataUnavailable";
import {
  createAcademicSession,
  createInstitution,
  updateInstitution,
  registerPhysicalRoom,
  registerProposedRoomRange,
  setAcademicSessionStatus,
  updateAcademicSessionDates,
  setSessionAutomation,
} from "@/app/admin/inventory/actions";
import { getAdminInventory } from "@/lib/data/admin-inventory";
import { isSupabaseSecretKeyConfigured } from "@/lib/supabase/secret-rest";
import { roomProposalProgress } from "@/lib/provider/room-proposal-progress";
import { annualSessionWouldOverlap } from "@/lib/booking/automatic-session";

interface AdminInventoryContentProps {
  searchParams: Promise<{
    view?: string;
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
  const roomProposals = inventory.roomProposals.submissions.filter(
    (submission) => !propertyId || submission.property_id === propertyId,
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

  const view=params.view === "institutions" || params.view === "sessions" ? params.view : params.feedbackSection==="sessions" ? "sessions" : "rooms";
  return (
    <div className="admin-page">
      <AdminPageHeading title={view==="institutions"?"Institutions":view==="sessions"?"Academic sessions":"Room registration"}
        shortcuts={view==="rooms"?[
          { href:"#capacity-checks", label:"Capacity checks",count:unverifiedRooms.length },
          { href:"#register-room", label:"Register a room" },
        ]:[]}>
        {view==="institutions"?"Manage university names and locations.":view==="sessions"?"Set booking dates and open or close each institutional calendar.":"Register physical rooms and verify capacity before publication."}
      </AdminPageHeading>
      <nav className="admin-review-queues" aria-label="Housing register">
        <Link href="/admin/inventory?view=institutions" aria-current={view==="institutions"?"page":undefined}>Institutions</Link>
        <Link href="/admin/inventory?view=sessions" aria-current={view==="sessions"?"page":undefined}>Sessions</Link>
        <Link href="/admin/inventory" aria-current={view==="rooms"?"page":undefined}>Registration</Link>
        <Link href={"/admin/rooms"+(propertyId ? "?propertyId="+propertyId : "")}>Occupancy →</Link>
      </nav>
      {params.feedbackSection !== "rooms" ? <AdminActionFeedback message={params.message} error={params.error} /> : null}

      {view==="sessions" && (      <section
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
                      <p className="mt-2 text-xs text-[var(--muted)]">{session.automatic === undefined ? "Automatic updates are currently unavailable." : session.automatic ? "Automatic dates and yearly renewal enabled." : "Automatic updates paused."}</p>
                      {session.automatic && <p className="mt-1 text-xs text-[var(--muted)]">Scheduled sessions open on their start date and close on their end date. A next-year draft is created only when its dates do not overlap.</p>}
                      {session.automatic && annualSessionWouldOverlap(session.starts_on, session.ends_on) ? <p className="mt-1 text-xs text-amber-900">These dates span more than a year. Adjust them before a next-year session can be created without overlapping.</p> : null}
                      {session.automatic && session.status === "closed" ? <p className="mt-1 text-xs text-amber-900">This session is closed. Activate it manually if you want bookings to open; automation does not reopen a closed session.</p> : null}
                    </div>
                    {session.status !== "archived" ? <details className="w-full rounded-2xl border border-[var(--border)] bg-white p-4 sm:max-w-xs">
                      <summary className="cursor-pointer text-sm font-semibold text-[var(--forest)]">Edit dates</summary>
                      <form action={updateAcademicSessionDates} className="mt-3 space-y-3">
                        <input type="hidden" name="sessionId" value={session.id} />
                        <input type="hidden" name="expectedStartsOn" value={session.starts_on} />
                        <input type="hidden" name="expectedEndsOn" value={session.ends_on} />
                        <label className="block text-sm font-semibold">Starts on<input className={fieldClassName} type="date" name="startsOn" defaultValue={session.starts_on} required /></label>
                        <label className="block text-sm font-semibold">Ends on<input className={fieldClassName} type="date" name="endsOn" defaultValue={session.ends_on} required /></label>
                        <p className="text-xs leading-5 text-[var(--muted)]">Dates cannot change once a booking references this session. Dates must not overlap another session for the same institution.</p>
                        <ActionSubmitButton pendingText="Saving…" className={buttonClassName}>Save dates</ActionSubmitButton>
                      </form>
                    </details> : null}
                    {session.status !== "archived" && session.automatic !== undefined ? <form action={setSessionAutomation} className="shrink-0">
                      <input type="hidden" name="sessionId" value={session.id} />
                      <input type="hidden" name="automatic" value={String(!session.automatic)} />
                      <ActionSubmitButton pendingText="Saving…" className="admin-row-action">{session.automatic ? "Pause automatic updates" : "Enable automatic updates"}</ActionSubmitButton>
                    </form> : null}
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
            New sessions start as drafts and open on their start date. A next-year draft is prepared automatically when dates do not overlap. You can pause automation. Dates for the same institution cannot overlap.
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
        </div>
      </section>)}
      {view==="institutions" && <section className="admin-section space-y-4">        <details className="admin-card group px-4 sm:px-5">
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
        <details open className="admin-card p-4">
          <summary className="cursor-pointer font-semibold">Edit institutions</summary>
          {inventory.universities.map(u=><details key={u.id} className="mt-3 border-t py-3 text-sm">
            <summary className="cursor-pointer">{u.name} · {u.city}, {u.state}</summary>
            <form className="mt-3 grid gap-3" action={updateInstitution}>
              <input type="hidden" name="id" value={u.id}/>
              <input type="hidden" name="oldName" value={u.name}/>
              <input type="hidden" name="oldCity" value={u.city}/>
              <input type="hidden" name="oldState" value={u.state}/>
              <label>Name<input className={fieldClassName} name="name" defaultValue={u.name} required maxLength={120}/></label>
              <label>City<input className={fieldClassName} name="city" defaultValue={u.city} required maxLength={120}/></label>
              <label>State<input className={fieldClassName} name="state" defaultValue={u.state} required maxLength={120}/></label>
              <label>Reason<input className={fieldClassName} name="reason" minLength={5} maxLength={500} required/></label>
              <ActionSubmitButton className={buttonClassName} pendingText="Saving…">Save changes</ActionSubmitButton>
            </form>
          </details>)}
        </details>
</section>}
      {view==="rooms" && (      <section id="rooms" aria-labelledby="rooms-heading" className="space-y-5 py-9">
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

        {propertyId ? <div className="grid gap-3 lg:grid-cols-2">
          {visibleRooms.length === 0 ? <p className="rounded-2xl border border-[var(--border)] bg-white p-5 text-sm text-[var(--muted)]">No rooms are registered for this property yet. Add a room below.</p> : null}
          {visibleRooms.map((room) => <details key={room.id} className="group rounded-2xl border border-[var(--border)] bg-white shadow-sm">
            <summary className="flex min-h-20 cursor-pointer list-none items-center justify-between gap-3 rounded-2xl p-4 focus-visible:outline-2 focus-visible:outline-[var(--emerald)] [&::-webkit-details-marker]:hidden">
              <span><span className="block font-serif text-xl text-[var(--forest)]">Room {room.room_code}</span><span className="mt-1 block text-xs text-[var(--muted)]">{roomTypeById.get(room.room_type_id)?.name ?? "Room type"} · {room.capacity_verified_at ? `${room.max_occupancy} ${room.max_occupancy === 1 ? "place" : "places"}` : "Capacity needs verification"}</span></span>
              <span className="flex items-center gap-2"><StatusBadge status={room.operational_status} /><span className="text-sm font-semibold text-[var(--emerald)] group-open:hidden">Manage</span><span className="hidden text-sm font-semibold text-[var(--emerald)] group-open:inline">Close</span></span>
            </summary>
            <div className="border-t border-[var(--border)] p-4"><AdminRoomManagement room={room} propertyName={propertyById.get(room.property_id)?.name ?? "Property"} roomTypeName={roomTypeById.get(room.room_type_id)?.name ?? "Room type"} features={inventory.features} fieldClassName={fieldClassName} buttonClassName={buttonClassName} /></div>
          </details>)}
        </div> : <AdminRecordTable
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
        />}

        {!inventory.roomProposals.available ? (
          <p role="status" className="text-sm text-amber-800">Landlord room proposals are temporarily unavailable. Individual room registration is still available.</p>
        ) : null}
        {inventory.roomProposals.available ? (
          <section aria-labelledby="proposed-room-ranges" className="space-y-4">
            <div>
              <h3 id="proposed-room-ranges" className="font-serif text-2xl text-[var(--forest)]">Landlord room proposals</h3>
              <p className="mt-1 text-sm text-[var(--muted)]">Confirm the rooms and their shared capacity before registering a range.</p>
            </div>
            {roomProposals.length === 0 ? <p className="admin-card rounded-2xl p-5 text-sm text-[var(--muted)]">No approved property submissions are available for this selection yet. Review the property details first.</p> : null}
            {roomProposals.flatMap((submission) => {
              const property = inventory.properties.find((item) => item.id === submission.property_id);
              if (!property || (propertyId && property.id !== propertyId)) return [];
              const readyToRegister = property.publication_status === "published" && property.verification_status === "verified";
              const types = inventory.roomTypes.filter((type) => type.property_id === property.id);
              const registered = new Set(inventory.rooms.filter((room) => room.property_id === property.id).map((room) => room.room_code.toLowerCase()));
              if (submission.proposed_room_ranges.length === 0) return [
                <article key={submission.id} className="admin-card max-w-2xl rounded-2xl p-5">
                  <h4 className="font-semibold">{property.name}</h4>
                  <p className="mt-2 text-sm text-[var(--muted)]">{submission.reported_physical_room_count == null ? "The landlord did not report a room count." : `The landlord reported ${submission.reported_physical_room_count} physical rooms.`} No individual room numbers were proposed. {registered.size} rooms are registered.</p>
                  {readyToRegister ? <a href="#register-room" className="admin-row-action mt-3">Register rooms individually</a> : <>
                    <p className="mt-2 text-sm text-amber-900">Finish publishing this property before registering its rooms.</p>
                    <Link className="admin-row-action mt-3" href={"/admin/reviews?queue=property-details&detailStatus=approved&record=" + encodeURIComponent(submission.id)}>Finish property publication</Link>
                  </>}
                </article>,
              ];
              return submission.proposed_room_ranges.map((range, index) => {
                const { first, last, total, registeredCount } = roomProposalProgress(range, registered);
                const conflicts = registeredCount > 0;
                if (!readyToRegister || registeredCount === total) return (
                  <article key={`${submission.id}:${index}`} className="admin-card max-w-2xl rounded-2xl p-5">
                    <h4 className="font-semibold">{property.name}: {first}–{last}</h4>
                    {registeredCount === total ? <p className="mt-2 text-sm text-emerald-800">All {total} rooms in this range are registered.</p> : <>
                      <p className="mt-2 text-sm text-amber-900">{total} proposed rooms are waiting. Publish and verify the property before registering its rooms.</p>
                      <Link className="admin-row-action mt-3" href={"/admin/reviews?queue=property-details&detailStatus=approved&record=" + encodeURIComponent(submission.id)}>Finish property publication</Link>
                    </>}
                  </article>
                );
                return (
                  <form key={`${submission.id}:${index}`} action={registerProposedRoomRange} className="admin-card max-w-2xl space-y-3 p-5">
                    <input type="hidden" name="submissionId" value={submission.id} />
                    <input type="hidden" name="rangeIndex" value={index} />
                    <div>
                      <h4 className="font-semibold">{property.name}: {first}–{last}</h4>
                      <p className="text-sm text-[var(--muted)]">{total} proposed rooms. Every room in this range will receive the capacity and features below.</p>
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
                    {conflicts ? <p role="status" className="text-sm text-amber-800">{registeredCount} of {total} rooms are already registered. Register the remaining rooms individually below.</p> : null}
                    <ActionSubmitButton pendingText="Registering rooms…" disabled={conflicts} className={buttonClassName}>Confirm and register rooms</ActionSubmitButton>
                  </form>
                );
              });
            })}
          </section>
        ) : null}

        <div className="grid items-start gap-4 xl:grid-cols-2">
        <form
          action={registerPhysicalRoom}
          id="register-room"
          className="admin-card max-w-2xl scroll-mt-24 p-5"
        >
          {propertyId ? <input type="hidden" name="propertyId" value={propertyId} /> : null}
          <h3 className="font-serif text-2xl text-[var(--forest)]">
            Add one room
          </h3>
          <p className="mt-1 text-sm leading-5 text-[var(--muted)]">
            Enter a room name and confirm its capacity.
          </p>
          <label className="mt-4 block text-sm font-semibold text-[var(--forest)]">
            Approved property and room type
            <select
              name="roomTypeId"
              required
              defaultValue={propertyId && visibleRoomTypes.length === 1 ? visibleRoomTypes[0].id : ""}
              className={fieldClassName}
            >
              <option value="" disabled>
                Select a room type
              </option>
              {approvedProperties.filter((property) => !propertyId || property.id === propertyId).map((property) => {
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
        <AdminBulkRoomForm propertyId={propertyId} features={inventory.features} fieldClassName={fieldClassName} buttonClassName={buttonClassName}
          roomTypes={approvedProperties.filter((property) => !propertyId || property.id === propertyId).flatMap((property) => inventory.roomTypes.filter((roomType) => roomType.property_id === property.id).map((roomType) => ({ id: roomType.id, label: `${property.name} · ${roomType.name}` })))} />
        </div>
      </section>)}
    </div>
  );
}
