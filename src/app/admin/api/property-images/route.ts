import { servePropertyImage } from "@/lib/property-image-response";

export async function GET(request: Request) {
  return servePropertyImage(request, true);
}
