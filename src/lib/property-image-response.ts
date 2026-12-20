import { canAccess } from "@/lib/admin/permissions";
import "server-only";

import { NextResponse } from "next/server";

import { getAdminSession } from "@/lib/admin/admin-session";
import { getCurrentProvider } from "@/lib/data/providers";
import { getPrivateStorageObject, supabaseSecretRest } from "@/lib/supabase/secret-rest";
import { PROPERTY_IMAGE_BUCKET } from "@/lib/property-images";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

interface PropertyImageRecord {
  id: string;
  property_id: string;
  storage_path: string;
}

interface PropertyImageOwner {
  id: string;
  provider_id: string;
  publication_status: string;
  verification_status: string;
}

function isValidStoragePath(path: string) {
  const parts = path.split("/");
  return (
    (parts.length === 2 || parts.length === 3) &&
    uuidPattern.test(parts[0]) &&
    parts.every(
      (part) => part.length > 0 && part !== "." && part !== ".." && /^[A-Za-z0-9._-]+$/.test(part),
    ) &&
    /\.(jpe?g|png|webp)$/i.test(parts[parts.length - 1])
  );
}

function unavailableImage() {
  return new NextResponse(null, {
    status: 404,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function servePropertyImage(request: Request, adminOnly = false) {
  const path = new URL(request.url).searchParams.get("path") ?? "";
  if (!isValidStoragePath(path)) {
    return unavailableImage();
  }

  const adminSession = adminOnly ? await getAdminSession() : null;
  if (adminOnly && (!adminSession || !canAccess(adminSession.role, "/admin/reviews"))) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  try {
    const images = await supabaseSecretRest<PropertyImageRecord[]>(
      `property_images?storage_path=eq.${encodeURIComponent(path)}&select=id,property_id,storage_path&limit=1`,
    );
    const image = images[0];
    if (!image || image.storage_path !== path) {
      return unavailableImage();
    }

    const properties = await supabaseSecretRest<PropertyImageOwner[]>(
      `properties?id=eq.${encodeURIComponent(image.property_id)}&select=id,provider_id,publication_status,verification_status&limit=1`,
    );
    const property = properties[0];
    if (!property) {
      return unavailableImage();
    }

    const isPublic =
      property.publication_status === "published" && property.verification_status === "verified";
    let isOwner = false;

    if (!adminOnly && !isPublic) {
      const { profile, provider } = await getCurrentProvider();
      isOwner =
        profile?.role === "provider" &&
        Boolean(provider) &&
        provider?.id === property.provider_id &&
        ["landlord", "property_manager"].includes(provider.provider_type);
    }

    if (!adminOnly && !isPublic && !isOwner) {
      return unavailableImage();
    }

    const stored = await getPrivateStorageObject(PROPERTY_IMAGE_BUCKET, path);
    const contentType = stored.headers.get("Content-Type")?.split(";")[0] ?? "";
    if (!stored.ok || !stored.body || !allowedTypes.has(contentType)) {
      return unavailableImage();
    }

    return new Response(stored.body, {
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "The property photo could not be loaded." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
