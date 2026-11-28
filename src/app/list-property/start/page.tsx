import { redirect } from "next/navigation";

export default function StartPropertyListingPage() {
  redirect("/provider/properties/new");
}
