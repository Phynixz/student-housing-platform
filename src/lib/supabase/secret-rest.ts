import "server-only";

import { supabasePublicConfig } from "@/lib/supabase/config";

interface SecretRestOptions extends RequestInit {
  prefer?: string;
}

function getSupabaseSecretKey() {
  const key = process.env.SUPABASE_SECRET_KEY?.trim();

  if (!key) {
    throw new Error("SUPABASE_SECRET_KEY is not configured on the server.");
  }

  return key;
}

export function isSupabaseSecretKeyConfigured() {
  return Boolean(process.env.SUPABASE_SECRET_KEY?.trim());
}

export async function getPrivateStorageObject(bucket: string, path: string) {
  const secretKey = getSupabaseSecretKey();
  const encodedPath = path.split("/").map(encodeURIComponent).join("/");
  return fetch(
    `${supabasePublicConfig.url}/storage/v1/object/authenticated/${encodeURIComponent(bucket)}/${encodedPath}`,
    {
      headers: { apikey: secretKey },
      cache: "no-store",
    },
  );
}

export async function copyStorageObject(sourceBucket: string, destinationBucket: string, path: string) {
  const secretKey = getSupabaseSecretKey();
  const response = await fetch(`${supabasePublicConfig.url}/storage/v1/object/copy`, {
    method: "POST",
    headers: {
      apikey: secretKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      bucketId: sourceBucket,
      sourceKey: path,
      destinationBucket,
      destinationKey: path,
    }),
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(`Storage copy failed (${response.status}): ${await response.text()}`);
  }
}

export async function supabaseSecretRest<T>(path: string, options: SecretRestOptions = {}): Promise<T> {
  const secretKey = getSupabaseSecretKey();
  const { prefer, headers, ...requestOptions } = options;

  const response = await fetch(`${supabasePublicConfig.url}/rest/v1/${path}`, {
    ...requestOptions,
    headers: {
      apikey: secretKey,
      "Content-Type": "application/json",
      ...(prefer ? { Prefer: prefer } : {}),
      ...headers,
    },
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(
      `Supabase server request failed with status ${response.status}: ${await response.text()}`,
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  // PostgREST also returns an empty 201 for inserts with return=minimal.
  const content = await response.text();
  return content ? (JSON.parse(content) as T) : (undefined as T);
}

export async function uploadApplicationDocument(path: string, mime: string, file: File) {
  const response = await fetch(
    supabasePublicConfig.url + "/storage/v1/object/application_documents/" + path,
    {
      method: "POST",
      headers: { apikey: getSupabaseSecretKey(), "Content-Type": mime },
      body: file,
      cache: "no-store",
    },
  );
  if (!response.ok) throw new Error("Upload failed.");
}

// Only called for a freshly generated path when the database rejected the attachment.
export async function discardUnattachedEvidence(path: string) {
  const response = await fetch(
    supabasePublicConfig.url + "/storage/v1/object/application_documents/" + path,
    {
      method: "DELETE",
      headers: { apikey: getSupabaseSecretKey() },
      cache: "no-store",
    },
  );
  if (!response.ok) console.error("Could not clean up unattached evidence.");
}

export async function uploadPublication(path: string, file: File) {
  const response = await fetch(supabasePublicConfig.url + "/storage/v1/object/agency-publications/" + path, {
    method: "POST",
    headers: { apikey: getSupabaseSecretKey(), "Content-Type": "application/pdf" },
    body: file,
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Publication failed.");
}
