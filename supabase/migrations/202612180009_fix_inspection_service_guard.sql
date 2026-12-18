-- Some environments have an additional student-update guard. Preserve its
-- restrictions while allowing the trusted server role to update inspections.
do $migration$
begin
  if to_regprocedure('private.guard_student_inspection_update()') is not null then
    execute $definition$
      create or replace function private.guard_student_inspection_update()
      returns trigger
      language plpgsql
      set search_path = ''
      as $function$
      begin
        if current_user in ('postgres', 'service_role') then
          return new;
        end if;

        if (select private.is_admin()) then
          return new;
        end if;

        if (select auth.uid()) = old.student_user_id then
          if new.student_user_id is distinct from old.student_user_id
            or new.property_id is distinct from old.property_id
            or new.room_type_id is distinct from old.room_type_id
            or new.contact_phone is distinct from old.contact_phone
            or new.note is distinct from old.note
            or new.created_at is distinct from old.created_at then
            raise exception 'Students cannot change protected inspection fields.';
          end if;

          if old.status not in ('requested'::public.inspection_status, 'confirmed'::public.inspection_status) then
            raise exception 'This inspection request can no longer be changed.';
          end if;

          if new.status not in ('requested'::public.inspection_status, 'cancelled'::public.inspection_status) then
            raise exception 'Invalid student inspection status change.';
          end if;

          if new.status = 'requested'::public.inspection_status and new.preferred_date < current_date then
            raise exception 'Choose today or a future inspection date.';
          end if;
        end if;

        return new;
      end;
      $function$;
    $definition$;
  end if;
end;
$migration$;
