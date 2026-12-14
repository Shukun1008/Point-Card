-- Point Card schema. Run once in Supabase SQL Editor.
create extension if not exists pgcrypto;

create table if not exists public.pc_staff (
  user_id uuid primary key references auth.users(id) on delete cascade,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.pc_customers (
  id uuid primary key default gen_random_uuid(),
  customer_name text not null,
  phone text,
  created_at timestamptz not null default now()
);
create table if not exists public.pc_cards (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.pc_customers(id) on delete cascade,
  business text not null check (business in ('rest_in_art','art_and_adda')),
  token uuid not null unique,
  points integer not null default 0 check (points between 0 and 8),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(customer_id,business)
);
create table if not exists public.pc_transactions (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references public.pc_cards(id) on delete cascade,
  action text not null check (action in ('card_created','point_added','reward_redeemed')),
  points_change integer not null,
  note text,
  staff_user_id uuid references auth.users(id),
  created_at timestamptz not null default now()
);

alter table public.pc_staff enable row level security;
alter table public.pc_customers enable row level security;
alter table public.pc_cards enable row level security;
alter table public.pc_transactions enable row level security;
-- No direct table access from anon/authenticated clients. All access goes through RPC functions.
revoke all on public.pc_staff, public.pc_customers, public.pc_cards, public.pc_transactions from anon, authenticated;

create or replace function public.pc_is_staff()
returns boolean language sql stable security definer set search_path=public,pg_temp
as $$ select exists(select 1 from public.pc_staff s where s.user_id=auth.uid() and s.active=true); $$;

create or replace function public.pc_get_card(p_token uuid)
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp
as $$
declare result jsonb;
begin
  select jsonb_build_object('customer_name',u.customer_name,'business',c.business,'points',c.points)
  into result from public.pc_cards c join public.pc_customers u on u.id=c.customer_id
  where c.token=p_token;
  return result;
end; $$;

create or replace function public.pc_staff_get_card(p_token uuid)
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp
as $$
declare result jsonb;
begin
  if not public.pc_is_staff() then raise exception 'Staff access required'; end if;
  select jsonb_build_object('customer_name',u.customer_name,'business',c.business,'points',c.points,'token',c.token)
  into result from public.pc_cards c join public.pc_customers u on u.id=c.customer_id
  where c.token=p_token;
  if result is null then raise exception 'Card not found'; end if;
  return result;
end; $$;

create or replace function public.pc_create_card(p_name text,p_phone text,p_business text,p_token uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp
as $$
declare cid uuid; cardid uuid;
begin
  if not public.pc_is_staff() then raise exception 'Staff access required'; end if;
  if length(trim(coalesce(p_name,'')))=0 then raise exception 'Customer name is required'; end if;
  if p_business not in ('rest_in_art','art_and_adda') then raise exception 'Invalid business'; end if;
  insert into public.pc_customers(customer_name,phone) values(trim(p_name),nullif(trim(p_phone),'')) returning id into cid;
  insert into public.pc_cards(customer_id,business,token) values(cid,p_business,p_token) returning id into cardid;
  insert into public.pc_transactions(card_id,action,points_change,note,staff_user_id)
  values(cardid,'card_created',0,'Card created',auth.uid());
  return jsonb_build_object('token',p_token,'card_id',cardid);
end; $$;

create or replace function public.pc_add_point(p_token uuid,p_note text default null)
returns jsonb language plpgsql security definer set search_path=public,pg_temp
as $$
declare cid uuid; current_points integer; new_points integer;
begin
  if not public.pc_is_staff() then raise exception 'Staff access required'; end if;
  select id,points into cid,current_points from public.pc_cards where token=p_token for update;
  if cid is null then raise exception 'Card not found'; end if;
  if current_points>=8 then raise exception 'Card has 8 points. Redeem the reward first.'; end if;
  new_points:=current_points+1;
  update public.pc_cards set points=new_points,updated_at=now() where id=cid;
  insert into public.pc_transactions(card_id,action,points_change,note,staff_user_id)
  values(cid,'point_added',1,coalesce(p_note,'Visit'),auth.uid());
  return jsonb_build_object('points',new_points);
end; $$;

create or replace function public.pc_redeem(p_token uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp
as $$
declare cid uuid; b text; current_points integer;
begin
  if not public.pc_is_staff() then raise exception 'Staff access required'; end if;
  select id,business,points into cid,b,current_points from public.pc_cards where token=p_token for update;
  if cid is null then raise exception 'Card not found'; end if;
  if b<>'art_and_adda' then raise exception 'REST IN ART reward has not been configured'; end if;
  if current_points<8 then raise exception 'Eight points are required'; end if;
  update public.pc_cards set points=0,updated_at=now() where id=cid;
  insert into public.pc_transactions(card_id,action,points_change,note,staff_user_id)
  values(cid,'reward_redeemed',-8,'ART & ADDA: free item of customer choice',auth.uid());
  return jsonb_build_object('points',0,'redeemed',true);
end; $$;

create or replace function public.pc_recent_cards()
returns table(customer_name text,business text,points integer,token uuid,updated_at timestamptz)
language plpgsql stable security definer set search_path=public,pg_temp
as $$
begin
  if not public.pc_is_staff() then raise exception 'Staff access required'; end if;
  return query select u.customer_name,c.business,c.points,c.token,c.updated_at
  from public.pc_cards c join public.pc_customers u on u.id=c.customer_id
  order by c.updated_at desc limit 50;
end; $$;

revoke all on function public.pc_is_staff() from public,anon,authenticated;
revoke all on function public.pc_get_card(uuid) from public,anon,authenticated;
revoke all on function public.pc_staff_get_card(uuid) from public,anon,authenticated;
revoke all on function public.pc_create_card(text,text,text,uuid) from public,anon,authenticated;
revoke all on function public.pc_add_point(uuid,text) from public,anon,authenticated;
revoke all on function public.pc_redeem(uuid) from public,anon,authenticated;
revoke all on function public.pc_recent_cards() from public,anon,authenticated;
grant execute on function public.pc_get_card(uuid) to anon,authenticated;
grant execute on function public.pc_staff_get_card(uuid) to authenticated;
grant execute on function public.pc_create_card(text,text,text,uuid) to authenticated;
grant execute on function public.pc_add_point(uuid,text) to authenticated;
grant execute on function public.pc_redeem(uuid) to authenticated;
grant execute on function public.pc_recent_cards() to authenticated;
