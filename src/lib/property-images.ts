export const PROPERTY_IMAGE_BUCKET = "property-images";
export const PROPERTY_DETAIL_STAGING_BUCKET = "property-detail-staging";
export const MAX_PROPERTY_IMAGES = 8;
export const MAX_PROPERTY_IMAGE_BYTES = 4 * 1024 * 1024;

export function propertyImagePublicUrl(storagePath: string) {
  return `/api/property-images?path=${encodeURIComponent(storagePath)}`;
}

export function adminPropertyImageUrl(storagePath: string) {
  return `/admin/api/property-images?path=${encodeURIComponent(storagePath)}`;
}
