import { randomUUID } from "node:crypto";

import { NextResponse } from "next/server";

import {
  getEditablePropertyDetailSubmission,
  getOwnedPropertyDetailSubmission,
} from "@/lib/data/property-details";
import { getCurrentProvider } from "@/lib/data/providers";
import { getAccessToken } from "@/lib/supabase/auth-server";
import { supabaseAuthenticatedRest } from "@/lib/supabase/authenticated-rest";
import { supabasePublicConfig } from "@/lib/supabase/config";
import {
  MAX_PROPERTY_IMAGE_BYTES,
  MAX_PROPERTY_IMAGES,
  PROPERTY_DETAIL_STAGING_BUCKET,
} from "@/lib/property-images";

const allowedTypes = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
]);

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

interface ValidatedUpload {
  file: File;
  extension: string;
}

async function validateImage(file: File): Promise<ValidatedUpload | null> {
  const extension = allowedTypes.get(file.type);

  if (!extension || file.size <= 0 || file.size > MAX_PROPERTY_IMAGE_BYTES) {
    return null;
  }

  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const isPng =
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a;
  const isWebp =
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";

  return (
    (extension === "jpg" && isJpeg) ||
    (extension === "png" && isPng) ||
    (extension === "webp" && isWebp)
  )
    ? { file, extension }
    : null;
}

async function saveSubmissionPhotos(
  submissionId: string,
  submission: NonNullable<
    Awaited<ReturnType<typeof getEditablePropertyDetailSubmission>>
  >,
  photoPaths: string[],
) {
  await supabaseAuthenticatedRest<string>("rpc/save_property_details_draft", {
    method: "POST",
    body: JSON.stringify({
      p_property_id: submission.property_id,
      p_submission_id: submissionId,
      p_description: submission.description,
      p_facility_notes: submission.facility_notes,
      p_security_details: submission.security_details,
      p_utility_details: submission.utility_details,
      p_connectivity_details: submission.connectivity_details,
      p_amenity_ids: submission.amenity_ids,
      p_photo_paths: photoPaths,
    }),
  });
}

async function getAuthorizedUploadContext(propertyId: string, submissionId: string) {
  const [{ user, profile, provider }, accessToken] = await Promise.all([
    getCurrentProvider(),
    getAccessToken(),
  ]);

  if (!user || !provider || !accessToken) {
    return { error: "Sign in with a landlord account to manage property photos.", status: 401 as const };
  }

  if (
    profile?.role !== "provider" ||
    !["landlord", "property_manager"].includes(provider.provider_type)
  ) {
    return { error: "Only landlords can manage photos for their own hostels.", status: 403 as const };
  }

  if (!uuidPattern.test(propertyId) || !uuidPattern.test(submissionId)) {
    return { error: "The property details draft could not be identified.", status: 400 as const };
  }

  const submission = await getEditablePropertyDetailSubmission(
    propertyId,
    provider.id,
    submissionId,
  );

  if (!submission) {
    return { error: "Photos can only be changed on your editable property details draft.", status: 403 as const };
  }

  return { accessToken, submission };
}

async function getAuthorizedPhotoReadContext(
  propertyId: string,
  submissionId: string,
) {
  const [{ user, profile, provider }, accessToken] = await Promise.all([
    getCurrentProvider(),
    getAccessToken(),
  ]);

  if (!user || !provider || !accessToken) {
    return {
      error: "Sign in with the landlord account that owns these photos.",
      status: 401 as const,
    };
  }

  if (
    profile?.role !== "provider" ||
    !["landlord", "property_manager"].includes(provider.provider_type)
  ) {
    return {
      error: "Only the owning landlord can view these submitted photos.",
      status: 403 as const,
    };
  }

  if (!uuidPattern.test(propertyId) || !uuidPattern.test(submissionId)) {
    return { error: "The photo submission could not be identified.", status: 400 as const };
  }

  const submission = await getOwnedPropertyDetailSubmission(
    propertyId,
    provider.id,
    submissionId,
  );

  if (!submission) {
    return { error: "This photo submission was not found.", status: 404 as const };
  }

  return { accessToken, submission };
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const propertyId = url.searchParams.get("propertyId") ?? "";
  const submissionId = url.searchParams.get("submissionId") ?? "";
  const storagePath = url.searchParams.get("path") ?? "";
  let context: Awaited<ReturnType<typeof getAuthorizedPhotoReadContext>>;

  try {
    context = await getAuthorizedPhotoReadContext(propertyId, submissionId);
  } catch {
    return NextResponse.json(
      { error: "The photo submission could not be verified. Try again." },
      { status: 500 },
    );
  }

  if ("error" in context) {
    return NextResponse.json({ error: context.error }, { status: context.status });
  }
  if (!context.submission.photo_paths.includes(storagePath)) {
    return NextResponse.json({ error: "This staged photo was not found." }, { status: 404 });
  }

  const encodedPath = storagePath.split("/").map(encodeURIComponent).join("/");
  const response = await fetch(
    `${supabasePublicConfig.url}/storage/v1/object/authenticated/${PROPERTY_DETAIL_STAGING_BUCKET}/${encodedPath}`,
    {
      headers: {
        apikey: supabasePublicConfig.publishableKey,
        Authorization: `Bearer ${context.accessToken}`,
      },
      cache: "no-store",
    },
  );
  if (!response.ok || !response.body) {
    return NextResponse.json({ error: "The staged photo could not be loaded." }, { status: 502 });
  }
  return new Response(response.body, {
    headers: {
      "Content-Type": response.headers.get("Content-Type") ?? "application/octet-stream",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function POST(request: Request) {
  const formData = await request.formData();
  const propertyId = String(formData.get("propertyId") ?? "").trim();
  const submissionId = String(formData.get("submissionId") ?? "").trim();
  const files = formData
    .getAll("files")
    .filter((item): item is File => item instanceof File && item.size > 0);

  if (files.length === 0) {
    return NextResponse.json(
      { error: "Choose at least one photo to upload." },
      { status: 400 },
    );
  }

  let context: Awaited<ReturnType<typeof getAuthorizedUploadContext>>;

  try {
    context = await getAuthorizedUploadContext(propertyId, submissionId);
  } catch {
    return NextResponse.json(
      { error: "The property details draft could not be verified. Try again." },
      { status: 500 },
    );
  }

  if ("error" in context) {
    return NextResponse.json(
      { error: context.error },
      { status: context.status },
    );
  }

  let existingImages: Array<{ id: string }> = [];
  try {
    existingImages = await supabaseAuthenticatedRest<Array<{ id: string }>>(
      `property_images?property_id=eq.${encodeURIComponent(
        propertyId,
      )}&select=id`,
    );
  } catch {
    return NextResponse.json(
      { error: "Current property photos could not be loaded. Try again." },
      { status: 500 },
    );
  }

  const remainingSlots =
    MAX_PROPERTY_IMAGES -
    existingImages.length -
    context.submission.photo_paths.length;

  if (files.length > remainingSlots) {
    return NextResponse.json(
      {
        error: `You can add ${Math.max(remainingSlots, 0)} more ${
          remainingSlots === 1 ? "photo" : "photos"
        } to this property.`,
      },
      { status: 400 },
    );
  }

  const pendingUploads = await Promise.all(files.map(validateImage));
  if (pendingUploads.some((upload) => upload === null)) {
    return NextResponse.json(
      {
        error:
          "Every photo must be a valid JPEG, PNG or WebP image no larger than 4 MB.",
      },
      { status: 400 },
    );
  }

  const storagePaths: string[] = [];
  try {
    for (const upload of pendingUploads as ValidatedUpload[]) {
      const storagePath = `${propertyId}/${submissionId}/${randomUUID()}.${upload.extension}`;
      const response = await fetch(
        `${supabasePublicConfig.url}/storage/v1/object/${PROPERTY_DETAIL_STAGING_BUCKET}/${storagePath}`,
        {
          method: "POST",
          headers: {
            apikey: supabasePublicConfig.publishableKey,
            Authorization: `Bearer ${context.accessToken}`,
            "Content-Type": upload.file.type,
            "cache-control": "3600",
            "x-upsert": "false",
          },
          body: upload.file,
          cache: "no-store",
        },
      );

      if (!response.ok) {
        if (storagePaths.length > 0) {
          console.error("Partially uploaded private property-detail photos require cleanup.", {
            propertyId,
            submissionId,
            count: storagePaths.length,
          });
        }
        return NextResponse.json(
          {
            error: storagePaths.length > 0
              ? "A photo could not be uploaded. Earlier private uploads need agency cleanup; try again."
              : "A photo could not be uploaded. Check your connection and try again.",
          },
          { status: response.status },
        );
      }

      storagePaths.push(storagePath);
    }

    const updatedPaths = [...context.submission.photo_paths, ...storagePaths];
    await saveSubmissionPhotos(submissionId, context.submission, updatedPaths);

    return NextResponse.json({
      photos: storagePaths.map((storagePath) => ({
        storagePath,
      })),
    });
  } catch (error) {
    console.error("Property detail photo upload failed.", error);
    return NextResponse.json(
      {
        error: storagePaths.length > 0
          ? "The photos could not be saved to this draft. Private uploads need agency cleanup; try again."
          : "The photos could not be saved to this draft. Try again.",
      },
      { status: 500 },
    );
  }
}

export async function DELETE(request: Request) {
  let payload: {
    propertyId?: string;
    submissionId?: string;
    storagePath?: string;
  };

  try {
    payload = (await request.json()) as typeof payload;
  } catch {
    return NextResponse.json({ error: "Photo request is invalid." }, { status: 400 });
  }

  const propertyId = payload.propertyId?.trim() ?? "";
  const submissionId = payload.submissionId?.trim() ?? "";
  const storagePath = payload.storagePath?.trim() ?? "";
  const context = await getAuthorizedUploadContext(propertyId, submissionId);

  if ("error" in context) {
    return NextResponse.json(
      { error: context.error },
      { status: context.status },
    );
  }

  if (!context.submission.photo_paths.includes(storagePath)) {
    return NextResponse.json({ error: "This staged photo was not found." }, { status: 404 });
  }

  try {
    await saveSubmissionPhotos(
      submissionId,
      context.submission,
      context.submission.photo_paths.filter((path) => path !== storagePath),
    );
  } catch {
    return NextResponse.json(
      { error: "The staged photo could not be removed from the draft." },
      { status: 500 },
    );
  }

  return NextResponse.json({ ok: true });
}
