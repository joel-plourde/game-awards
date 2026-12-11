create table bingo_private.season_schedule (year int primary key, starts_at timestamptz);
insert into bingo_private.season_schedule values(2027,null);
create table bingo_private.season_final(room_id uuid not null references bingo_private.room(id),year int not null,closed_at timestamptz not null default now(),primary key(room_id,year));
create table bingo_private.final_card(room_id uuid not null,year int not null,id uuid primary key,card jsonb not null,foreign key(room_id,year) references bingo_private.season_final);
alter table bingo_private.season_schedule enable row level security;
alter table bingo_private.season_final enable row level security;
alter table bingo_private.final_card enable row level security;
revoke all on bingo_private.season_schedule,bingo_private.season_final,bingo_private.final_card from public,anon,authenticated;
grant select on bingo_private.season_schedule to service_role;
grant select,insert on bingo_private.season_final,bingo_private.final_card to service_role;
create function bingo_private.finish_year(r uuid,y int) returns void language plpgsql set search_path='' as $$
begin
perform pg_advisory_xact_lock(hashtextextended(r::text,7));
insert into bingo_private.season_final(room_id,year) values(r,y);
insert into bingo_private.final_card select r,y,c.id,(to_jsonb(c)-'room_id')||jsonb_build_object('marks',coalesce(p.marks,'{}'::integer[]))
from bingo_private.card c left join bingo_private.play_progress p on p.card_id=c.id and p.card_version=c.version
where c.room_id=r and not exists(select 1 from bingo_private.final_card a where a.id=c.id);
end $$;
revoke all on function bingo_private.finish_year(uuid,int) from public,anon,authenticated;grant execute on function bingo_private.finish_year(uuid,int) to service_role;
create function public.awards_bingo_season(p_token text,p_action text,p_payload jsonb,p_client_hash text) returns jsonb language plpgsql set search_path='' as $$
declare r uuid;y int;starts timestamptz;locked boolean;res jsonb;state jsonb;h text;
begin
if current_user<>'service_role' then return jsonb_build_object('error','forbidden','status',403);end if;
h:=encode(sha256(convert_to(p_token,'UTF8')),'hex');
select id into r from bingo_private.room where (token_hash=h or short_token_hash=h) and revoked_at is null and (expires_at is null or expires_at>now());
if r is null then return jsonb_build_object('error','invalid_invitation','status',403);end if;
perform pg_advisory_xact_lock(hashtextextended(r::text,7));
select coalesce(max(year)+1,2026) into y from bingo_private.season_final where room_id=r;
select starts_at into starts from bingo_private.season_schedule where year=y;
locked:=y>2026 and (starts is null or now()<starts-interval '24 hours');
state:=jsonb_build_object('year',y,'starts_at',starts,'locked',locked,'years',(select coalesce(jsonb_agg(year order by year desc),'[]') from bingo_private.season_final where room_id=r));
if p_action in ('archive','finalize') then
res:=public.awards_bingo(p_token,'list','{}',p_client_hash);if res?'error' then return res;end if;
if p_action='archive' then
return jsonb_build_object('season',state,'cards',(select coalesce(jsonb_agg(card order by card->>'title'),'[]') from bingo_private.final_card where room_id=r and year::text=p_payload->>'year'));
end if;
if locked or (p_payload->>'year') is distinct from y::text then return jsonb_build_object('error','season_locked','status',409);end if;
perform bingo_private.finish_year(r,y);return jsonb_build_object('ok',true);
end if;
if locked and p_action in ('live','mark','reset_progress') then return jsonb_build_object('error','season_locked','status',409);end if;
if exists(select 1 from bingo_private.final_card where room_id=r and id::text=p_payload->>'id') then return jsonb_build_object('error','archived','status',409);end if;
if p_action in ('live','mark','reset_progress','progress') then res:=public.awards_bingo_live(p_token,p_action,p_payload,p_client_hash);
else res:=public.awards_bingo(p_token,p_action,p_payload,p_client_hash);end if;
if res?'cards' then res:=jsonb_set(res,'{cards}',coalesce((select jsonb_agg(v order by ord) from jsonb_array_elements(res->'cards') with ordinality x(v,ord) where not exists(select 1 from bingo_private.final_card a where a.room_id=r and a.id::text=v->>'id')),'[]'));end if;
return res||jsonb_build_object('season',state);
end $$;
revoke all on function public.awards_bingo_season(text,text,jsonb,text) from public,anon,authenticated;
grant execute on function public.awards_bingo_season(text,text,jsonb,text) to service_role;