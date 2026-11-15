import { getCurrentProvider } from "@/lib/data/providers";
import {
  buildOccupancyReport,
  buildPaymentReport,
  getLandlordWorkspace,
  scopeLandlordWorkspace,
} from "@/lib/data/landlord-portal";

function csvCell(value: string | number) {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function toCsv(rows: Array<Array<string | number>>) {
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
}

function slugify(value: string) {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "property"
  );
}

export async function GET(request: Request) {
  const { user, provider } = await getCurrentProvider();

  if (!user) {
    return new Response("Authentication required.", { status: 401 });
  }

  if (!provider) {
    return new Response("A provider profile is required.", { status: 403 });
  }

  if (provider.provider_type === "agent") {
    return new Response("Reports are not available for agent accounts.", {
      status: 403,
    });
  }

  const url = new URL(request.url);
  const type = url.searchParams.get("type");
  const propertyId = url.searchParams.get("property") || null;

  if (type !== "payments" && type !== "occupancy") {
    return new Response("Unknown report type.", { status: 400 });
  }

  const workspace = await getLandlordWorkspace(provider.id);

  if (
    propertyId &&
    !workspace.properties.some((property) => property.id === propertyId)
  ) {
    return new Response("Property not found.", { status: 404 });
  }

  const scoped = scopeLandlordWorkspace(workspace, propertyId);
  const scopedProperty = propertyId
    ? workspace.properties.find((property) => property.id === propertyId)
    : null;
  const today = new Date().toISOString().slice(0, 10);
  const scopeSlug = scopedProperty ? slugify(scopedProperty.name) : "portfolio";
  const filename = `${type}-${scopeSlug}-${today}.csv`;

  const rows =
    type === "payments"
      ? [
          [
            "Reference",
            "Property",
            "Room type",
            "Amount (NGN)",
            "Status",
            "Paid at",
            "Verified at",
            "Created at",
          ],
          ...buildPaymentReport(scoped, propertyId ?? undefined).map((row) => [
            row.reference,
            row.property,
            row.roomType,
            row.amount,
            row.status,
            row.paidAt,
            row.verifiedAt,
            row.createdAt,
          ]),
        ]
      : [
          [
            "Property",
            "University",
            "Area",
            "Room type",
            "Annual rent (NGN)",
            "Total rooms",
            "Occupied rooms",
            "Available rooms",
            "Occupancy",
            "Availability updated",
          ],
          ...buildOccupancyReport(scoped, propertyId ?? undefined).map((row) => [
            row.property,
            row.university,
            row.area,
            row.roomType,
            row.annualRent,
            row.totalRooms,
            row.occupiedRooms,
            row.availableRooms,
            row.occupancyRate,
            row.availabilityUpdatedAt,
          ]),
        ];

  return new Response(`\uFEFF${toCsv(rows)}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
