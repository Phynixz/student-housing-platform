"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

// Existing inbox items and submission actions use fragment-only links.
export default function LegacyRecordLink({base}:{base:string}) {
  const router = useRouter();
  useEffect(()=>{
    function locate() {
      const hash = window.location.hash;
      let dest: string | undefined;
      if (base === "/provider/reports") {
        if (/^#settlement-[a-f\d-]+$/i.test(hash)) dest = "/provider/settlements"+window.location.search+hash;
      } else if (/^#occupant-[a-f\d-]+$/i.test(hash)) dest = base+"?view=bookings"+hash;
      else if (/^#request-[a-f\d-]+$/i.test(hash)) dest = base+"?view=requests"+hash;
      else if (hash==="#oversight"||hash==="#property-rooms") dest=base+"/rooms";
      else if (["#agency-review","#listing-feedback","#property-activity"].includes(hash)) dest=base+"?view=review"+hash;
      else if (hash==="#property-information") dest=base+"?view=information"+hash;
      if (dest) router.replace(dest);
    }
    locate();
    window.addEventListener("hashchange", locate);
    return ()=>window.removeEventListener("hashchange",locate);
  },[base,router]);
  return null;
}
