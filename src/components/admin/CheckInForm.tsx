import { confirmCheckIn } from "@/app/admin/payments/finance-actions";

export default function CheckInForm({
  booking,
  date,
  revision,
}: {
  booking: string;
  date?: string | null;
  revision?: number | null;
}) {
  const field = "mt-1 block w-full rounded border bg-white p-2";
  return (
    <details open={!date} className="my-3 rounded-xl border p-3 text-sm">
      <summary className="cursor-pointer font-semibold">
        {date ? "Confirmed check-in · " + date + " · Correct date" : "Confirm the booking check-in date"}
      </summary>
      <form action={confirmCheckIn} className="mt-3 grid gap-3">
        <input type="hidden" name="booking" value={booking} />
        <input type="hidden" name="revision" value={revision ?? ""} />
        <p>
          Verify the date against the booking agreement or a documented check-in. The academic session may
          start on a different day.
        </p>
        <label>
          Check-in date
          <input className={field} type="date" required name="date" />
        </label>
        <label>
          Evidence reference and reason
          <input className={field} required minLength={5} maxLength={500} name="reason" />
        </label>
        <label>
          <input type="checkbox" required name="verified" /> I checked the booking-specific evidence.
        </label>
        <button className="admin-row-action justify-self-start">Confirm date</button>
      </form>
    </details>
  );
}
