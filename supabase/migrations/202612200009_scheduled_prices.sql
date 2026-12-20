-- Keep historical identifiers even if a listing edit later replaces a fee.
alter table public.portal_requests add column price_target uuid, add column price_label text;
create index proposal_due on public.portal_requests(kind,price_target,effective_on,reviewed_at,id)
  where status='approved' and price_target is not null;
create table public.price_applications (
  request_id uuid primary key references public.portal_requests,
  outcome text not null check(outcome in ('applied','superseded','unavailable')),
  processed_at timestamptz not null default now()
);
alter table public.price_applications enable row level security;
revoke all on public.price_applications from public,anon,authenticated,service_role;
grant select on public.price_applications to service_role;
revoke update on public.portal_requests from service_role;
grant update(status,feedback,reviewed_at) on public.portal_requests to service_role;

create function private.check_price_proposal() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if tg_op='UPDATE' then
    new.reviewed_at:=clock_timestamp();
    return new;
  end if;
  if new.status<>'pending' then raise exception 'Review required'; end if;
  new.price_label:=null;
  if new.kind='rent' then
    select name into new.price_label from public.room_types
      where id=new.price_target and property_id=new.property_id;
  elsif new.kind='fee' then
    select r.name || ' / ' || f.label into new.price_label
      from public.property_fees f join public.room_types r on r.id=f.room_type_id
      where f.id=new.price_target and r.property_id=new.property_id;
  else
    new.price_target:=null;
    return new;
  end if;
  if new.price_label is null then raise exception 'Invalid pricing target'; end if;
  if new.effective_on < (now() at time zone 'Africa/Lagos')::date then raise exception 'Invalid effective date'; end if;
  return new;
end $$;
create trigger check_price_proposal before insert or update on public.portal_requests
for each row execute function private.check_price_proposal();

create function private.apply_due_pricing() returns void language plpgsql security definer set search_path='' as $$
declare
  proposal public.portal_requests;
  result text;
  today date := (clock_timestamp() at time zone 'Africa/Lagos')::date;
begin
  perform pg_advisory_xact_lock(20261220,9);
  for proposal in
    select p.* from public.portal_requests p
    where p.status='approved' and p.price_target is not null and p.effective_on<=today
      and not exists(select from public.price_applications a where a.request_id=p.id)
    order by p.effective_on,p.reviewed_at,p.id
  loop
    result:='unavailable';
    if exists(select from public.portal_requests other where other.status='approved'
        and other.kind=proposal.kind and other.price_target=proposal.price_target
        and other.effective_on<=today and (other.effective_on,other.reviewed_at,other.id)>
          (proposal.effective_on,proposal.reviewed_at,proposal.id)) then
      result:='superseded';
    elsif exists(select from public.properties p join public.providers v on v.id=p.provider_id
        where p.id=proposal.property_id and v.profile_id=proposal.requester for share of p,v) then
      if proposal.kind='rent' then
        update public.room_types set annual_rent=proposal.amount_naira
        where id=proposal.price_target and property_id=proposal.property_id and name=proposal.price_label;
      else
        update public.property_fees f set amount=proposal.amount_naira from public.room_types r
        where f.id=proposal.price_target and r.id=f.room_type_id and r.property_id=proposal.property_id
          and r.name || ' / ' || f.label=proposal.price_label;
      end if;
      if found then result:='applied'; end if;
    end if;
    insert into public.price_applications(request_id,outcome) values(proposal.id,result);
    insert into public.audit_events(actor,action,entity,record_id,detail)
      values('system','price_'||result,'portal_requests',proposal.id,proposal.price_label||' / NGN '||proposal.amount_naira);
    if result='unavailable' then
      insert into public.agency_notifications(queue,summary,record_id)
      values('properties','Price target changed. Review the proposal.',proposal.id);
    end if;
  end loop;
end $$;
revoke all on function private.apply_due_pricing() from public,anon,authenticated,service_role;
create function private.apply_approved_price() returns trigger language plpgsql security definer set search_path='' as $$
begin
  perform private.apply_due_pricing();
  return new;
end $$;
create trigger apply_approved_price after update on public.portal_requests
for each row when (new.status='approved' and new.price_target is not null) execute function private.apply_approved_price();
select cron.schedule('decrown-due-prices','*/5 * * * *','select private.apply_due_pricing()');
