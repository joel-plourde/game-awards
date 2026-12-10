-- Awards Night: invite-scoped play progress, separate from saved card versions.
create table bingo_private.play_progress (
  card_id uuid primary key references bingo_private.card(id) on delete cascade,
  card_version integer not null check (card_version > 0),
  marks integer[] not null default '{}'::integer[] check (
    cardinality(marks) <= 25 and marks <@ array[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24]
  )
);
alter table bingo_private.play_progress enable row level security;
revoke all on bingo_private.play_progress from public, anon, authenticated;
grant select, insert, update, delete on bingo_private.play_progress to service_role;

create function public.awards_bingo_live(p_token text, p_action text, p_payload jsonb default '{}'::jsonb, p_client_hash text default '')
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  v_hash text;
  v_room_id uuid;
  v_card bingo_private.card%rowtype;
  v_id uuid;
  v_hits integer;
  v_index integer;
  v_marks integer[];
begin
  if current_user <> 'service_role' then return jsonb_build_object('error','forbidden','status',403); end if;
  if p_token is null or p_token !~ '^([a-f0-9]{64}|[A-Za-z0-9_-]{22})$' then
    return jsonb_build_object('error','invalid_invitation','status',403);
  end if;
  if coalesce(p_client_hash,'') !~ '^[a-f0-9]{64}$' or p_action is null or
    p_action not in ('live','progress','mark','reset_progress') or jsonb_typeof(p_payload) is distinct from 'object' then
    return jsonb_build_object('error','invalid_input','status',400);
  end if;
  delete from bingo_private.rate_limit where window_start < now() - interval '10 minutes';
  insert into bingo_private.rate_limit as r (client_hash,window_start,hits)
  values (p_client_hash,date_trunc('minute',now()),1)
  on conflict (client_hash) do update
  set hits = case when r.window_start = date_trunc('minute',now()) then r.hits + 1 else 1 end,
      window_start = date_trunc('minute',now())
  returning hits into v_hits;
  if v_hits > 180 then return jsonb_build_object('error','rate_limited','status',429); end if;
  v_hash := encode(sha256(convert_to(p_token,'UTF8')),'hex');
  select id into v_room_id from bingo_private.room
  where (token_hash=v_hash or short_token_hash=v_hash)
    and revoked_at is null and (expires_at is null or expires_at > now());
  if not found then return jsonb_build_object('error','invalid_invitation','status',403); end if;

  if p_action='live' then
    return jsonb_build_object('cards',coalesce((
      select jsonb_agg(jsonb_build_object('id',c.id,'version',c.version,'title',c.title,'creator',c.creator,
        'free_space',c.free_space,'marks',coalesce(p.marks,'{}'::integer[])) order by c.updated_at desc,c.id)
      from bingo_private.card c left join bingo_private.play_progress p on p.card_id=c.id and p.card_version=c.version
      where c.room_id=v_room_id
    ),'[]'::jsonb));
  end if;
  if coalesce(p_payload->>'id','') !~ '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$'
    or coalesce(p_payload->>'version','') !~ '^[0-9]{1,9}$' then
    return jsonb_build_object('error','invalid_input','status',400);
  end if;
  v_id := (p_payload->>'id')::uuid;
  if p_action='progress' then
    select * into v_card from bingo_private.card where id=v_id and room_id=v_room_id;
  else
    -- Lock this card to serialize patches against each other and card edits/deletion.
    select * into v_card from bingo_private.card where id=v_id and room_id=v_room_id for update;
  end if;
  if not found then return jsonb_build_object('error','not_found','status',404); end if;
  if v_card.version <> (p_payload->>'version')::integer then return jsonb_build_object('error','conflict','status',409); end if;
  select marks into v_marks from bingo_private.play_progress where card_id=v_id and card_version=v_card.version;
  v_marks := coalesce(v_marks,'{}'::integer[]);
  if p_action='progress' then return jsonb_build_object('progress',v_marks); end if;
  if p_action='mark' then
    if jsonb_typeof(p_payload->'index') is distinct from 'number'
      or coalesce(p_payload->>'index','') !~ '^([0-9]|1[0-9]|2[0-4])$'
      or jsonb_typeof(p_payload->'marked') is distinct from 'boolean' then
      return jsonb_build_object('error','invalid_input','status',400);
    end if;
    v_index := (p_payload->>'index')::integer;
    if v_card.free_space and v_index=12 then return jsonb_build_object('error','invalid_input','status',400); end if;
    if (p_payload->>'marked')::boolean then
      if not (v_index=any(v_marks)) then v_marks := array_append(v_marks,v_index); end if;
    else
      v_marks := array_remove(v_marks,v_index);
    end if;
  else
    v_marks := '{}'::integer[];
  end if;
  insert into bingo_private.play_progress as p(card_id,card_version,marks) values(v_id,v_card.version,v_marks)
  on conflict(card_id) do update set card_version=excluded.card_version,marks=excluded.marks
  where (p.card_version,p.marks) is distinct from (excluded.card_version,excluded.marks);
  return jsonb_build_object('progress',v_marks);
end;
$$;
revoke all on function public.awards_bingo_live(text,text,jsonb,text) from public, anon, authenticated;
grant execute on function public.awards_bingo_live(text,text,jsonb,text) to service_role;
comment on function public.awards_bingo_live(text,text,jsonb,text) is 'Invite-scoped score projection and atomic mark updates; service role only.';
