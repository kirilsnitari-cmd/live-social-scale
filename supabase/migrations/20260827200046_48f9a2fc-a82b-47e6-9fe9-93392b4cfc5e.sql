-- Minimal, backend-enforced host role.
-- can_manage_community is the single predicate behind community-event
-- creation/moderation (trigger private.assert_event_community + events policies),
-- so widening it here grants hosts exactly the event powers they need and
-- nothing else: delete/transfer/settings paths check owner_id directly.
CREATE OR REPLACE FUNCTION private.can_manage_community(_community_id uuid, _user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT _community_id IS NOT NULL AND _user_id IS NOT NULL AND (
    EXISTS (
      SELECT 1 FROM public.communities c
       WHERE c.id = _community_id AND c.owner_id = _user_id
    )
    OR EXISTS (
      SELECT 1 FROM public.community_members m
       WHERE m.community_id = _community_id
         AND m.user_id = _user_id
         AND m.status = 'member'
         AND m.role IN ('host', 'admin')
    )
  )
$function$;

-- Owner-only role management. Only 'host' and 'member' can be assigned:
-- ownership transfer keeps its own dedicated function.
CREATE OR REPLACE FUNCTION public.set_community_role(_community uuid, _user uuid, _role text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare _me uuid := auth.uid(); _owner uuid;
begin
  if _me is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if _role not in ('host', 'member') then
    raise exception 'недопустимая роль' using errcode = '22023';
  end if;

  select owner_id into _owner from public.communities where id = _community;
  if _owner is null then raise exception 'сообщество не найдено'; end if;
  if _owner <> _me then
    raise exception 'только владелец меняет роли' using errcode = '42501';
  end if;
  if _user = _owner then
    raise exception 'роль владельца изменить нельзя' using errcode = '42501';
  end if;

  update public.community_members
     set role = _role
   where community_id = _community
     and user_id = _user
     and status = 'member';

  if not found then raise exception 'участник не найден'; end if;
  return _role;
end;
$function$;

REVOKE ALL ON FUNCTION public.set_community_role(uuid, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_community_role(uuid, uuid, text) TO authenticated;