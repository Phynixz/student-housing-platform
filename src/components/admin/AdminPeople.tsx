import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { canAccess } from "@/lib/admin/permissions";
import { requireAdmin } from "@/lib/data/admin";
import { getAdminClients, type AdminClient } from "@/lib/data/admin-clients";
import { directory } from "@/lib/data/admin-directory";
import {
  bookingDetails, profilePayments, recordId, stays, studentFields, studentProfile,
  type PeopleQuery, type Student, type Stay,
} from "@/lib/data/admin-people";
import { supabaseSecretRest } from "@/lib/supabase/secret-rest";
import AdminWorkspaceNav from "./AdminWorkspaceNav";
import AdminPageHeading from "./AdminPageHeading";
import AdminRecordTable from "./AdminRecordTable";
import AdminStatus from "./AdminStatus";
import DirectorySearch from "./DirectorySearch";

type Section = "students" | "landlords" | "bookings";
type Props = {section: Section;searchParams: Promise<PeopleQuery>};
const date = (value:string) => value.slice(0,10);
const money = (kobo:number | null) => kobo === null ? "Pending" : "₦" + (kobo / 100).toLocaleString("en-NG",{minimumFractionDigits:2});
const human = (value:string) => value.replaceAll("_", " ");
const reference = (id:string) => <Link className="agency-link" href={"/admin/bookings?id=" + id}>{id.slice(0,8)}</Link>;
const caseLink = (id:string) => <Link className="agency-link" href={"/admin/payments?view=cancellations&table.cancellation-requests.record=" + id + "#financial-review"}>View case</Link>;
function Pager({page,more,base}:{page:number;more:boolean;base:string}) {
  if(!more && page===1) return null;
  return <nav className="agency-pager" aria-label="Results">
    {page>1 && <Link className="admin-row-action" href={base+"&page="+(page-1)}>Previous</Link>}
    Page {page}
    {more && <Link className="admin-row-action" href={base+"&page="+(page+1)}>Next</Link>}
  </nav>;
}

function status(row:Stay) {
  return <AdminStatus tone={row.confirmed?"positive":row.status==="cancelled"?"negative":"neutral"}>
    {row.confirmed?"Confirmed":human(row.status)}
  </AdminStatus>;
}

function Stays({rows}:{rows:Stay[]}) {
  return <AdminRecordTable label="Bookings" columns={["Property / room","Student","Session","Status","Booking"]} empty="No bookings found."
    records={rows.map(row=>({id:row.id,title:row.property,cells:[
      <Link key="property" className="agency-link" href={"/admin/properties?property="+row.property_id}>{row.property}<small>Room {row.room_code}</small></Link>,
      <Link key="person" className="agency-link" href={"/admin/students?id="+row.student_user_id}>{row.full_name||"Student profile"}</Link>,
      <span key="session">{row.session}<small>{row.session_starts_on} – {row.session_ends_on}</small></span>,
      status(row),reference(row.id),
    ]}))}/>;
}

function Receipts({rows}:{rows:Awaited<ReturnType<typeof profilePayments>>}) {
  return <AdminRecordTable label="Payments" columns={["Property / booking","Transaction","Student paid","Landlord due","Received","Reconciliation"]} empty="No payment attempts."
    records={rows.slice(0,12).map(r=>({id:r.reference,title:r.reference,cells:[
      <span key="property">{r.property_name}<small>{reference(r.booking_id)}</small></span>,
      <span key="attempt"><Link className="agency-link" href={"/admin/payments/ledger?reference="+encodeURIComponent(r.reference)}>{r.reference}</Link><small>{r.mode} · {date(r.created_at)} · {human(r.payment_status)}</small></span>,
      money(r.paid_kobo),money(r.landlord_due_kobo),money(r.landlord_received_kobo),human(r.reconciliation_status),
    ]}))}/>;
}

async function Booking({id}:{id:string}) {
  const {booking:b,room,attempts,cases}=await bookingDetails(id);
  return <>
    <Link className="agency-link" href="/admin/bookings">← All bookings</Link>
    <AdminPageHeading title={b.property+" · "+b.room_code}>Booking {b.id}</AdminPageHeading>
    <dl className="agency-facts">
      <div><dt>Student</dt><dd><Link className="agency-link" href={"/admin/students?id="+b.student_user_id}>{b.full_name || "Student profile"}</Link></dd></div>
      <div><dt>Session</dt><dd>{b.session}<small>{b.session_starts_on} – {b.session_ends_on}</small></dd></div>
      <div><dt>Booking</dt><dd>{status(b)}</dd></div>
      <div><dt>Confirmed check-in</dt><dd>{b.confirmed_check_in || "Awaiting confirmation"}</dd></div>
    </dl>
    <nav className="agency-actions" aria-label="Related records">
      <Link className="admin-row-action" href={"/admin/properties?property="+b.property_id}>Property</Link>
      {room && <Link className="admin-row-action" href={"/admin/rooms?propertyId="+b.property_id+"&room="+room.property_room_id+"&session="+b.academic_session_id}>Room occupancy</Link>}
      {room?.properties && <Link className="admin-row-action" href={"/admin/landlords?id="+room.properties.provider_id}>Landlord</Link>}
      {attempts && <Link className="admin-row-action" href={"/admin/payments?view=holds&table.reservations.record="+b.id+"&propertyId="+b.property_id+"#holds"}>Reservation & check-in</Link>}
    </nav>
    {attempts && <><h2 className="agency-subheading">Payments and settlements</h2><Receipts rows={attempts}/></>}
    {cases.length>0 && <><h2 className="agency-subheading">Cancellation requests</h2>
      {cases.map(c=><p key={c.id}>{date(c.created_at)} · {human(c.status)} {attempts && caseLink(c.id)}</p>)}</>}
  </>;
}

async function Directory({section,params}:{section:Section;params:PeopleQuery}) {
  if (section==="bookings") {
    const result = await stays(params);
    const scope = params.propertyId ? recordId(params.propertyId) : "";
    return <>
      <AdminPageHeading title="Bookings">Find a reservation by student, property, room, academic session or full booking ID.</AdminPageHeading>
      <form className="agency-actions" action="/admin/bookings">
        {scope && <input type="hidden" name="propertyId" value={scope}/>}
        <label>Search bookings<input name="q" type="search" maxLength={80} defaultValue={result.q}/></label>
        <button className="admin-row-action">Search</button>
        <Link href="/admin/bookings" className="agency-link">{scope?"Clear property filter":"Reset"}</Link>
      </form>
      <Stays rows={result.rows}/>
      <Pager {...result} base={"/admin/bookings?q="+encodeURIComponent(result.q)+(scope?"&propertyId="+scope:"")}/>
    </>;
  }
  if (section==="students") {
    const results=await directory<Student>("students",params,studentFields);
    return <>
      <AdminPageHeading title="Students">Open a student record to review stays, applications and cancellations.</AdminPageHeading>
      <DirectorySearch results={results} label="Student name" path="/admin/students"/>
      <AdminRecordTable label="Students" columns={["Student","Institution","Joined","Profile"]} empty="No matching student accounts."
        records={results.rows.map(s=>({id:s.id,title:s.full_name||"Student",cells:[
          s.full_name||"Unnamed student",s.universities?.name||"Not selected",date(s.created_at),
          <Link key="open" className="agency-link" href={"/admin/students?id="+s.id}>View student</Link>,
        ]}))}/>
    </>;
  }
  const results=await getAdminClients(params);
  return <>
    <AdminPageHeading title="Landlords">Find landlords, property managers and agents by name or contact number.</AdminPageHeading>
    <DirectorySearch results={results} label="Landlord name or phone" path="/admin/landlords"/>
    <AdminRecordTable label="Landlords" columns={["Landlord","Contact phone","Verification","Properties","Profile"]} empty="No matching provider accounts."
      records={results.rows.map(l=>({id:l.id,title:l.display_name||"Landlord",cells:[
        <span key="name">{l.display_name||l.profiles?.full_name||"Unnamed landlord"}<small>{human(l.provider_type)}</small></span>,
        l.profiles?.phone||"Missing",<AdminStatus key="status" tone={l.verification_status==="verified"?"positive":"pending"}>{l.verification_status}</AdminStatus>,
        l.properties.length,<Link key="open" className="agency-link" href={"/admin/landlords?id="+l.id}>View landlord</Link>,
      ]}))}/>
  </>;
}

async function History({section,id,view,provider,canPay,page,base}:{
  section:"students"|"landlords"; id:string; view:string; provider?:AdminClient; canPay:boolean;
  page:number; base:string;
}) {
  const range = "&limit=13&offset="+(page-1)*12;
  if (view==="payments" && canPay) {
    const rows = await profilePayments(section,id,page);
    return <><Receipts rows={rows}/><Pager page={page} base={base} more={rows.length>12}/></>;
  }
  if (view==="cancellations" && section==="students") {
    const rows=await supabaseSecretRest<{id:string;booking_id:string;property_name:string;created_at:string;status:string;refund_status?:string}[]>(
      "cancellation_register?select=id,booking_id,property_name,created_at,status"+(canPay?",refund_status":"")+
      "&student_id=eq."+id+"&order=created_at.desc,id"+range);
    return <>
      <AdminRecordTable label="Cancellations" columns={["Property","Requested","Booking","Status",...(canPay?["Review"]:[])]} empty="No cancellation history."
        records={rows.slice(0,12).map(r=>({id:r.id,title:r.property_name,cells:[
          r.property_name,date(r.created_at),reference(r.booking_id),human(r.refund_status??r.status),...(canPay?[caseLink(r.id)]:[]),
        ]}))}/>
      <Pager page={page} base={base} more={rows.length>12}/>
    </>;
  }
  if(provider && view==="requests") {
    const rows=await supabaseSecretRest<{id:string;property_id:string;properties:{name:string};created_at:string;kind:string;intervention_booking_id:string|null;status:string;}[]>(
      "portal_requests?select=id,property_id,properties(name),created_at,kind,intervention_booking_id,status&requester=eq."+
      recordId(provider.profile_id)+"&order=created_at.desc,id"+range);
    return <>
      <AdminRecordTable label="Agency requests" columns={["Property","Type","Requested","Status","Case"]} empty="No requests."
        records={rows.slice(0,12).map(r=>({id:r.id,title:r.properties.name,cells:[
          r.properties.name,r.intervention_booking_id?<span key="booking">Intervention · {reference(r.intervention_booking_id)}</span>:human(r.kind),
          date(r.created_at),r.status,<Link key="review" className="agency-link" href={"/admin/properties?property="+r.property_id+"&table.property-requests.record="+r.id+"#requests"}>Open request</Link>,
        ]}))}/>
      <Pager page={page} base={base} more={rows.length>12}/>
    </>;
  }
  if(provider && view==="properties") return <AdminRecordTable label="Properties" columns={["Property","Publication","Verification","Review","Rooms"]} empty="No submitted properties."
    searchLabel="Search property or area"
    records={provider.properties.map(p=>({id:p.id,title:p.name,searchable:p.name+" "+p.area,cells:[
      <Link key="name" className="agency-link" href={"/admin/properties?property="+p.id}>{p.name}<small>{p.area}</small></Link>,
      human(p.publication_status),human(p.verification_status),
      <Link key="review" className="agency-link" href={"/admin/reviews?queue=property-details&propertyId="+p.id}>Review updates</Link>,
      <Link key="occupancy" className="agency-link" href={"/admin/rooms?propertyId="+p.id}>Occupancy</Link>,
    ]}))}/>;
  const result=await stays({page:String(page)},provider?{properties:provider.properties.map(p=>p.id)}:{student:id});
  return <><Stays rows={result.rows}/><Pager {...result} base={base}/></>;
}

async function Content({section,searchParams}:Props) {
  const actor=await requireAdmin("/admin/"+section);
  const params=await searchParams;
  if (params.id === undefined) return <Directory section={section} params={params}/>;
  const id=recordId(params.id);
  if(section==="bookings") return <Booking id={id}/>;
  const canPay=canAccess(actor.role,"/admin/payments");
  const provider=section==="landlords" ? (await getAdminClients({record:id})).rows.find(row=>row.id===id) : undefined;
  const student=section==="students" ? await studentProfile(id) : null;
  if(!provider && !student) notFound();
  const tabs = [
    ...(provider?[["properties","Properties & occupancy"]]:[]),
    ["bookings","Booking history"],
    provider?["requests","Interventions & requests"]:["cancellations","Cancellations"],
    ...(canPay?[["payments",provider?"Payments & settlements":"Payment history"]]:[]),
  ];
  const view=tabs.find(([key])=>key===params.view)?.[0]??tabs[0][0];
  const path="/admin/"+section;
  const base=path+"?id="+id+"&view=";
  const page=Math.min(100000,Math.max(1,Math.trunc(Number(params.page))||1));
  const name=provider?.display_name || provider?.profiles?.full_name || student?.full_name || "Unnamed account";
  return <>
    <Link href={path} className="agency-link">← All {section}</Link>
    <AdminPageHeading title={name}>{provider ? human(provider.provider_type) : "Student"} · {id}</AdminPageHeading>
    <dl className="agency-facts">
      {provider && <>
        <div><dt>Contact name</dt><dd>{provider.profiles?.full_name || "Not provided"}</dd></div>
        <div><dt>Contact phone</dt><dd>{provider.profiles?.phone || "Required before submission"}</dd></div>
        <div><dt>Provider verification</dt><dd>{human(provider.verification_status)}</dd></div>
      </>}
      {student && <div><dt>Institution</dt><dd>{student.universities?.name || "Not selected"}</dd></div>}
      <div><dt>Joined</dt><dd>{date((provider??student!).created_at)}</dd></div>
      {student && <div><dt>Applications</dt><dd><Link className="agency-link" href={"/admin/applications?student="+id}>Open applications</Link></dd></div>}
      {provider && ["pending","unverified"].includes(provider.verification_status) && <div><dt>Review</dt><dd>
        <Link className="agency-link" href={"/admin/reviews?queue=providers&record="+id}>Review verification</Link>
      </dd></div>}
    </dl>
    <nav className="admin-review-queues" aria-label="Profile sections">
      {tabs.map(([key,label])=><Link key={key} aria-current={view===key?"page":undefined} href={base+key}>{label}</Link>)}
    </nav>
    <History section={section} id={id} view={view} page={page} provider={provider} canPay={canPay} base={base+view}/>
  </>;
}

export default function AdminPeople(props:Props) {
  return <AdminWorkspaceNav current={props.section}>
    <div className="admin-page agency-people">
      <Suspense fallback={<p role="status">Loading records…</p>}><Content {...props}/></Suspense>
    </div>
  </AdminWorkspaceNav>;
}
