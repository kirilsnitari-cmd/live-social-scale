alter table public.places
  add column if not exists photos text[] not null default '{}'::text[],
  add column if not exists opening_hours text,
  add column if not exists phone text,
  add column if not exists website text,
  add column if not exists review_note text,
  add column if not exists reviewed_at timestamptz;

create or replace function public.tg_places_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $function$
declare
  _is_admin boolean := coalesce(private.has_role(auth.uid(), 'admin'::public.app_role), false);
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then
      new.owner_id := auth.uid();
    end if;
    if not _is_admin then
      new.status := 'pending';
      new.is_demo := false;
      new.review_note := null;
      new.reviewed_at := null;
    end if;
    new.is_verified := (new.status = 'approved');
    return new;
  end if;

  if not _is_admin then
    new.owner_id := old.owner_id;
    new.is_demo := old.is_demo;
    -- An owner editing a venue that needs changes resubmits it for review.
    if old.status = 'rejected' then
      new.status := 'pending';
      new.review_note := null;
      new.reviewed_at := null;
    else
      new.status := old.status;
      new.review_note := old.review_note;
      new.reviewed_at := old.reviewed_at;
    end if;
  else
    if new.status is distinct from old.status then
      new.reviewed_at := now();
    end if;
  end if;
  new.is_verified := (new.status = 'approved');
  new.updated_at := now();
  return new;
end;
$function$;