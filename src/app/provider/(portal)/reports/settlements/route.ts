import { download, landlordRows, selection } from "@/lib/data/finance-reports";
export async function GET(request: Request) {
  let s;
  try {
    s = selection({ ...Object.fromEntries(new URL(request.url).searchParams), report: "settlements" });
  } catch {
    return new Response("Invalid filters", { status: 400 });
  }
  return download(await landlordRows(s, true), "settlements", true);
}
