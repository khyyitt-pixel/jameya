-- جمعية: schema + tables + row-level security + functions
create schema if not exists jameya;
grant usage on schema jameya to anon, authenticated;

create table if not exists jameya.circles (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references auth.users(id) on delete cascade,
  name text not null,
  code text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists jameya.members (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references jameya.circles(id) on delete cascade,
  name text not null,
  freq text not null default '',
  installment numeric not null default 0,
  total numeric not null default 0,
  joined boolean not null default false,
  token text not null unique default encode(gen_random_bytes(18), 'hex'),
  created_at timestamptz not null default now()
);

create table if not exists jameya.records (
  member_id uuid not null references jameya.members(id) on delete cascade,
  circle_id uuid not null references jameya.circles(id) on delete cascade,
  month text not null,
  unit int not null,
  m int,
  amount numeric,
  h int,
  canceled boolean not null default false,
  c numeric,
  primary key (member_id, month, unit)
);

create index if not exists members_circle_idx on jameya.members (circle_id);
create index if not exists records_circle_idx on jameya.records (circle_id);
create index if not exists circles_owner_idx on jameya.circles (owner);

alter table jameya.circles enable row level security;
alter table jameya.members enable row level security;
alter table jameya.records enable row level security;

grant select, insert, update, delete on jameya.circles, jameya.members, jameya.records to authenticated;

drop policy if exists circles_owner on jameya.circles;
create policy circles_owner on jameya.circles
  for all to authenticated
  using (owner = auth.uid())
  with check (owner = auth.uid());

drop policy if exists members_owner on jameya.members;
create policy members_owner on jameya.members
  for all to authenticated
  using (exists (select 1 from jameya.circles c where c.id = members.circle_id and c.owner = auth.uid()))
  with check (exists (select 1 from jameya.circles c where c.id = members.circle_id and c.owner = auth.uid()));

drop policy if exists records_owner on jameya.records;
create policy records_owner on jameya.records
  for all to authenticated
  using (exists (select 1 from jameya.circles c where c.id = records.circle_id and c.owner = auth.uid()))
  with check (exists (select 1 from jameya.circles c where c.id = records.circle_id and c.owner = auth.uid()));

-- head: create a circle with its own code
create or replace function jameya.create_circle(p_name text)
returns jameya.circles
language plpgsql security definer set search_path = jameya, public as $$
declare
  v_code text;
  v_row jameya.circles;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'name required'; end if;
  loop
    v_code := lpad((1000 + floor(random() * 9000))::int::text, 4, '0');
    exit when not exists (select 1 from jameya.circles c where c.code = v_code);
  end loop;
  insert into jameya.circles (owner, name, code) values (auth.uid(), trim(p_name), v_code)
  returning * into v_row;
  return v_row;
end $$;

create or replace function jameya.delete_circle(p_id uuid)
returns void
language plpgsql security definer set search_path = jameya, public as $$
begin
  delete from jameya.circles where id = p_id and owner = auth.uid();
end $$;

-- head: add a member by hand
create or replace function jameya.add_member(p_circle uuid, p_name text, p_freq text, p_inst numeric, p_total numeric)
returns jameya.members
language plpgsql security definer set search_path = jameya, public as $$
declare v_row jameya.members;
begin
  if not exists (select 1 from jameya.circles c where c.id = p_circle and c.owner = auth.uid()) then
    raise exception 'not your circle';
  end if;
  insert into jameya.members (circle_id, name, freq, installment, total, joined)
  values (p_circle, trim(p_name), coalesce(p_freq, ''), coalesce(p_inst, 0), coalesce(p_total, 0), false)
  returning * into v_row;
  return v_row;
end $$;

create or replace function jameya.set_member(p_member uuid, p_freq text, p_inst numeric, p_total numeric)
returns void
language plpgsql security definer set search_path = jameya, public as $$
begin
  update jameya.members m
     set freq = coalesce(p_freq, m.freq),
         installment = coalesce(p_inst, m.installment),
         total = coalesce(p_total, m.total)
   where m.id = p_member
     and exists (select 1 from jameya.circles c where c.id = m.circle_id and c.owner = auth.uid());
end $$;

-- member: join with the circle code, no account
create or replace function jameya.join_circle(p_code text, p_name text, p_freq text, p_inst numeric, p_total numeric)
returns json
language plpgsql security definer set search_path = jameya, public as $$
declare
  v_circle jameya.circles;
  v_member jameya.members;
begin
  select * into v_circle from jameya.circles c where c.code = regexp_replace(coalesce(p_code, ''), '\D', '', 'g');
  if v_circle.id is null then raise exception 'no such code'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'name required'; end if;
  if coalesce(p_freq, '') = '' then raise exception 'period required'; end if;
  if coalesce(p_inst, 0) <= 0 then raise exception 'amount required'; end if;

  select * into v_member from jameya.members m
   where m.circle_id = v_circle.id and lower(trim(m.name)) = lower(trim(p_name)) limit 1;

  if v_member.id is null then
    insert into jameya.members (circle_id, name, freq, installment, total, joined)
    values (v_circle.id, trim(p_name), p_freq, p_inst, coalesce(p_total, 0), true)
    returning * into v_member;
  else
    update jameya.members m
       set freq = p_freq, installment = p_inst, total = coalesce(nullif(p_total, 0), m.total), joined = true
     where m.id = v_member.id
     returning * into v_member;
  end if;

  return json_build_object(
    'member_id', v_member.id,
    'token', v_member.token,
    'circle_name', v_circle.name,
    'circle_code', v_circle.code,
    'member_name', v_member.name
  );
end $$;

-- member: read own state
create or replace function jameya.member_state(p_token text)
returns json
language plpgsql security definer set search_path = jameya, public as $$
declare
  v_member jameya.members;
  v_circle jameya.circles;
  v_records json;
begin
  select * into v_member from jameya.members m where m.token = p_token;
  if v_member.id is null then raise exception 'unknown member'; end if;
  select * into v_circle from jameya.circles c where c.id = v_member.circle_id;
  select coalesce(json_agg(json_build_object(
           'month', r.month, 'unit', r.unit, 'm', r.m, 'amount', r.amount,
           'h', r.h, 'canceled', r.canceled, 'c', r.c)), '[]'::json)
    into v_records
    from jameya.records r where r.member_id = v_member.id;
  return json_build_object(
    'member', json_build_object(
      'id', v_member.id, 'name', v_member.name, 'freq', v_member.freq,
      'installment', v_member.installment, 'total', v_member.total),
    'circle', json_build_object('name', v_circle.name, 'code', v_circle.code),
    'records', v_records
  );
end $$;

-- member: claim a payment
create or replace function jameya.member_claim(p_token text, p_month text, p_unit int, p_amount numeric, p_day int)
returns void
language plpgsql security definer set search_path = jameya, public as $$
declare v_member jameya.members;
begin
  select * into v_member from jameya.members m where m.token = p_token;
  if v_member.id is null then raise exception 'unknown member'; end if;
  if coalesce(p_amount, 0) <= 0 then raise exception 'amount required'; end if;
  insert into jameya.records (member_id, circle_id, month, unit, m, amount, h, canceled, c)
  values (v_member.id, v_member.circle_id, p_month, p_unit, p_day, p_amount, null, false, null)
  on conflict (member_id, month, unit) do update
    set m = excluded.m, amount = excluded.amount, h = null, canceled = false;
end $$;

-- head: confirm / cancel / undo / collect / uncollect a unit
create or replace function jameya.head_patch(p_member uuid, p_month text, p_unit int, p_action text, p_day int)
returns void
language plpgsql security definer set search_path = jameya, public as $$
declare
  v_member jameya.members;
begin
  select * into v_member from jameya.members m
   where m.id = p_member
     and exists (select 1 from jameya.circles c where c.id = m.circle_id and c.owner = auth.uid());
  if v_member.id is null then raise exception 'not your member'; end if;

  if p_action = 'confirm' then
    insert into jameya.records (member_id, circle_id, month, unit, h, canceled)
    values (v_member.id, v_member.circle_id, p_month, p_unit, p_day, false)
    on conflict (member_id, month, unit) do update set h = p_day, canceled = false;
  elsif p_action = 'cancel' then
    update jameya.records set h = null, canceled = true
     where member_id = v_member.id and month = p_month and unit = p_unit;
  elsif p_action = 'undo' then
    update jameya.records set h = null, canceled = false
     where member_id = v_member.id and month = p_month and unit = p_unit;
  elsif p_action = 'collect' then
    insert into jameya.records (member_id, circle_id, month, unit, c)
    values (v_member.id, v_member.circle_id, p_month, p_unit, v_member.total)
    on conflict (member_id, month, unit) do update set c = v_member.total;
  elsif p_action = 'uncollect' then
    update jameya.records set c = null
     where member_id = v_member.id and month = p_month and unit = p_unit;
  end if;
end $$;

grant execute on function jameya.join_circle(text, text, text, numeric, numeric) to anon, authenticated;
grant execute on function jameya.member_state(text) to anon, authenticated;
grant execute on function jameya.member_claim(text, text, int, numeric, int) to anon, authenticated;
grant execute on function jameya.create_circle(text) to authenticated;
grant execute on function jameya.delete_circle(uuid) to authenticated;
grant execute on function jameya.add_member(uuid, text, text, numeric, numeric) to authenticated;
grant execute on function jameya.set_member(uuid, text, numeric, numeric) to authenticated;
grant execute on function jameya.head_patch(uuid, text, int, text, int) to authenticated;
-- expose the API through public functions with a jameya_ prefix
create or replace function public.jameya_create_circle(p_name text)
returns json language plpgsql security definer set search_path = jameya, public as $$
declare v_code text; v_row jameya.circles;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if coalesce(trim(p_name),'') = '' then raise exception 'name required'; end if;
  loop
    v_code := lpad((1000 + floor(random()*9000))::int::text, 4, '0');
    exit when not exists (select 1 from jameya.circles c where c.code = v_code);
  end loop;
  insert into jameya.circles (owner, name, code) values (auth.uid(), trim(p_name), v_code) returning * into v_row;
  return json_build_object('id', v_row.id, 'name', v_row.name, 'code', v_row.code);
end $$;

create or replace function public.jameya_list_circles()
returns json language plpgsql security definer set search_path = jameya, public as $$
declare v json;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select coalesce(json_agg(json_build_object(
      'id', c.id, 'name', c.name, 'code', c.code,
      'members', (select count(*) from jameya.members m where m.circle_id = c.id),
      'pending', (select count(*) from jameya.records r where r.circle_id = c.id and r.m is not null and r.h is null and r.canceled = false)
    ) order by c.created_at), '[]'::json) into v
    from jameya.circles c where c.owner = auth.uid();
  return v;
end $$;

create or replace function public.jameya_circle_state(p_circle uuid)
returns json language plpgsql security definer set search_path = jameya, public as $$
declare v_circle jameya.circles; v_members json; v_records json;
begin
  select * into v_circle from jameya.circles c where c.id = p_circle and c.owner = auth.uid();
  if v_circle.id is null then raise exception 'not your circle'; end if;
  select coalesce(json_agg(json_build_object(
      'id', m.id, 'name', m.name, 'freq', m.freq, 'installment', m.installment,
      'total', m.total, 'joined', m.joined) order by m.created_at), '[]'::json)
    into v_members from jameya.members m where m.circle_id = v_circle.id;
  select coalesce(json_agg(json_build_object(
      'member_id', r.member_id, 'month', r.month, 'unit', r.unit, 'm', r.m,
      'amount', r.amount, 'h', r.h, 'canceled', r.canceled, 'c', r.c)), '[]'::json)
    into v_records from jameya.records r where r.circle_id = v_circle.id;
  return json_build_object(
    'circle', json_build_object('id', v_circle.id, 'name', v_circle.name, 'code', v_circle.code),
    'members', v_members, 'records', v_records);
end $$;

create or replace function public.jameya_add_member(p_circle uuid, p_name text, p_freq text, p_inst numeric, p_total numeric)
returns json language plpgsql security definer set search_path = jameya, public as $$
declare v_row jameya.members;
begin
  if not exists (select 1 from jameya.circles c where c.id = p_circle and c.owner = auth.uid()) then
    raise exception 'not your circle';
  end if;
  insert into jameya.members (circle_id, name, freq, installment, total, joined)
  values (p_circle, trim(p_name), coalesce(p_freq,''), coalesce(p_inst,0), coalesce(p_total,0), false)
  returning * into v_row;
  return json_build_object('id', v_row.id, 'name', v_row.name, 'freq', v_row.freq,
    'installment', v_row.installment, 'total', v_row.total, 'joined', v_row.joined);
end $$;

create or replace function public.jameya_set_member(p_member uuid, p_freq text, p_inst numeric, p_total numeric)
returns void language plpgsql security definer set search_path = jameya, public as $$
begin
  update jameya.members m
     set freq = coalesce(p_freq, m.freq),
         installment = coalesce(p_inst, m.installment),
         total = coalesce(p_total, m.total)
   where m.id = p_member
     and exists (select 1 from jameya.circles c where c.id = m.circle_id and c.owner = auth.uid());
end $$;

create or replace function public.jameya_delete_circle(p_id uuid)
returns void language plpgsql security definer set search_path = jameya, public as $$
begin
  delete from jameya.circles where id = p_id and owner = auth.uid();
end $$;

create or replace function public.jameya_head_patch(p_member uuid, p_month text, p_unit int, p_action text, p_day int)
returns void language plpgsql security definer set search_path = jameya, public as $$
declare v_member jameya.members;
begin
  select * into v_member from jameya.members m
   where m.id = p_member
     and exists (select 1 from jameya.circles c where c.id = m.circle_id and c.owner = auth.uid());
  if v_member.id is null then raise exception 'not your member'; end if;
  if p_action = 'confirm' then
    insert into jameya.records (member_id, circle_id, month, unit, h, canceled)
    values (v_member.id, v_member.circle_id, p_month, p_unit, p_day, false)
    on conflict (member_id, month, unit) do update set h = p_day, canceled = false;
  elsif p_action = 'cancel' then
    update jameya.records set h = null, canceled = true where member_id = v_member.id and month = p_month and unit = p_unit;
  elsif p_action = 'undo' then
    update jameya.records set h = null, canceled = false where member_id = v_member.id and month = p_month and unit = p_unit;
  elsif p_action = 'collect' then
    insert into jameya.records (member_id, circle_id, month, unit, c)
    values (v_member.id, v_member.circle_id, p_month, p_unit, v_member.total)
    on conflict (member_id, month, unit) do update set c = v_member.total;
  elsif p_action = 'uncollect' then
    update jameya.records set c = null where member_id = v_member.id and month = p_month and unit = p_unit;
  end if;
end $$;

create or replace function public.jameya_join_circle(p_code text, p_name text, p_freq text, p_inst numeric, p_total numeric)
returns json language plpgsql security definer set search_path = jameya, public as $$
declare v_circle jameya.circles; v_member jameya.members;
begin
  select * into v_circle from jameya.circles c where c.code = regexp_replace(coalesce(p_code,''), '[^0-9]', '', 'g');
  if v_circle.id is null then raise exception 'no such code'; end if;
  if coalesce(trim(p_name),'') = '' then raise exception 'name required'; end if;
  if coalesce(p_freq,'') = '' then raise exception 'period required'; end if;
  if coalesce(p_inst,0) <= 0 then raise exception 'amount required'; end if;
  select * into v_member from jameya.members m
   where m.circle_id = v_circle.id and lower(trim(m.name)) = lower(trim(p_name)) limit 1;
  if v_member.id is null then
    insert into jameya.members (circle_id, name, freq, installment, total, joined)
    values (v_circle.id, trim(p_name), p_freq, p_inst, coalesce(p_total,0), true)
    returning * into v_member;
  else
    update jameya.members m set freq = p_freq, installment = p_inst,
      total = coalesce(nullif(p_total,0), m.total), joined = true
     where m.id = v_member.id returning * into v_member;
  end if;
  return json_build_object('member_id', v_member.id, 'token', v_member.token,
    'circle_name', v_circle.name, 'circle_code', v_circle.code, 'member_name', v_member.name);
end $$;

create or replace function public.jameya_member_state(p_token text)
returns json language plpgsql security definer set search_path = jameya, public as $$
declare v_member jameya.members; v_circle jameya.circles; v_records json;
begin
  select * into v_member from jameya.members m where m.token = p_token;
  if v_member.id is null then raise exception 'unknown member'; end if;
  select * into v_circle from jameya.circles c where c.id = v_member.circle_id;
  select coalesce(json_agg(json_build_object('month', r.month, 'unit', r.unit, 'm', r.m,
      'amount', r.amount, 'h', r.h, 'canceled', r.canceled, 'c', r.c)), '[]'::json)
    into v_records from jameya.records r where r.member_id = v_member.id;
  return json_build_object(
    'member', json_build_object('id', v_member.id, 'name', v_member.name, 'freq', v_member.freq,
      'installment', v_member.installment, 'total', v_member.total),
    'circle', json_build_object('name', v_circle.name, 'code', v_circle.code),
    'records', v_records);
end $$;

create or replace function public.jameya_member_claim(p_token text, p_month text, p_unit int, p_amount numeric, p_day int)
returns void language plpgsql security definer set search_path = jameya, public as $$
declare v_member jameya.members;
begin
  select * into v_member from jameya.members m where m.token = p_token;
  if v_member.id is null then raise exception 'unknown member'; end if;
  if coalesce(p_amount,0) <= 0 then raise exception 'amount required'; end if;
  insert into jameya.records (member_id, circle_id, month, unit, m, amount, h, canceled, c)
  values (v_member.id, v_member.circle_id, p_month, p_unit, p_day, p_amount, null, false, null)
  on conflict (member_id, month, unit) do update set m = excluded.m, amount = excluded.amount, h = null, canceled = false;
end $$;

grant execute on function public.jameya_create_circle(text) to authenticated;
grant execute on function public.jameya_list_circles() to authenticated;
grant execute on function public.jameya_circle_state(uuid) to authenticated;
grant execute on function public.jameya_add_member(uuid, text, text, numeric, numeric) to authenticated;
grant execute on function public.jameya_set_member(uuid, text, numeric, numeric) to authenticated;
grant execute on function public.jameya_delete_circle(uuid) to authenticated;
grant execute on function public.jameya_head_patch(uuid, text, int, text, int) to authenticated;
grant execute on function public.jameya_join_circle(text, text, text, numeric, numeric) to anon, authenticated;
grant execute on function public.jameya_member_state(text) to anon, authenticated;
grant execute on function public.jameya_member_claim(text, text, int, numeric, int) to anon, authenticated;
-- hardening: no PUBLIC execute, and a member key rotates when he re-joins
revoke execute on function public.jameya_create_circle(text) from public;
revoke execute on function public.jameya_list_circles() from public;
revoke execute on function public.jameya_circle_state(uuid) from public;
revoke execute on function public.jameya_add_member(uuid, text, text, numeric, numeric) from public;
revoke execute on function public.jameya_set_member(uuid, text, numeric, numeric) from public;
revoke execute on function public.jameya_delete_circle(uuid) from public;
revoke execute on function public.jameya_head_patch(uuid, text, int, text, int) from public;
revoke execute on function public.jameya_join_circle(text, text, text, numeric, numeric) from public;
revoke execute on function public.jameya_member_state(text) from public;
revoke execute on function public.jameya_member_claim(text, text, int, numeric, int) from public;

grant execute on function public.jameya_create_circle(text) to authenticated;
grant execute on function public.jameya_list_circles() to authenticated;
grant execute on function public.jameya_circle_state(uuid) to authenticated;
grant execute on function public.jameya_add_member(uuid, text, text, numeric, numeric) to authenticated;
grant execute on function public.jameya_set_member(uuid, text, numeric, numeric) to authenticated;
grant execute on function public.jameya_delete_circle(uuid) to authenticated;
grant execute on function public.jameya_head_patch(uuid, text, int, text, int) to authenticated;
grant execute on function public.jameya_join_circle(text, text, text, numeric, numeric) to anon, authenticated;
grant execute on function public.jameya_member_state(text) to anon, authenticated;
grant execute on function public.jameya_member_claim(text, text, int, numeric, int) to anon, authenticated;

create or replace function public.jameya_join_circle(p_code text, p_name text, p_freq text, p_inst numeric, p_total numeric)
returns json language plpgsql security definer set search_path = jameya, public as $$
declare v_circle jameya.circles; v_member jameya.members;
begin
  select * into v_circle from jameya.circles c where c.code = regexp_replace(coalesce(p_code,''), '[^0-9]', '', 'g');
  if v_circle.id is null then raise exception 'no such code'; end if;
  if coalesce(trim(p_name),'') = '' then raise exception 'name required'; end if;
  if coalesce(p_freq,'') = '' then raise exception 'period required'; end if;
  if coalesce(p_inst,0) <= 0 then raise exception 'amount required'; end if;
  select * into v_member from jameya.members m
   where m.circle_id = v_circle.id and lower(trim(m.name)) = lower(trim(p_name)) limit 1;
  if v_member.id is null then
    insert into jameya.members (circle_id, name, freq, installment, total, joined)
    values (v_circle.id, trim(p_name), p_freq, p_inst, coalesce(p_total,0), true)
    returning * into v_member;
  else
    update jameya.members m
       set freq = p_freq,
           installment = p_inst,
           total = coalesce(nullif(p_total,0), m.total),
           joined = true,
           token = encode(gen_random_bytes(18), 'hex')
     where m.id = v_member.id
     returning * into v_member;
  end if;
  return json_build_object('member_id', v_member.id, 'token', v_member.token,
    'circle_name', v_circle.name, 'circle_code', v_circle.code, 'member_name', v_member.name);
end $$;
create or replace function public.jameya_join_circle(p_code text, p_name text, p_freq text, p_inst numeric, p_total numeric)
returns json language plpgsql security definer set search_path = jameya, public, extensions as $$
declare v_circle jameya.circles; v_member jameya.members;
begin
  select * into v_circle from jameya.circles c where c.code = regexp_replace(coalesce(p_code,''), '[^0-9]', '', 'g');
  if v_circle.id is null then raise exception 'no such code'; end if;
  if coalesce(trim(p_name),'') = '' then raise exception 'name required'; end if;
  if coalesce(p_freq,'') = '' then raise exception 'period required'; end if;
  if coalesce(p_inst,0) <= 0 then raise exception 'amount required'; end if;
  select * into v_member from jameya.members m
   where m.circle_id = v_circle.id and lower(trim(m.name)) = lower(trim(p_name)) limit 1;
  if v_member.id is null then
    insert into jameya.members (circle_id, name, freq, installment, total, joined)
    values (v_circle.id, trim(p_name), p_freq, p_inst, coalesce(p_total,0), true)
    returning * into v_member;
  else
    update jameya.members m
       set freq = p_freq,
           installment = p_inst,
           total = coalesce(nullif(p_total,0), m.total),
           joined = true,
           token = encode(gen_random_bytes(18), 'hex')
     where m.id = v_member.id
     returning * into v_member;
  end if;
  return json_build_object('member_id', v_member.id, 'token', v_member.token,
    'circle_name', v_circle.name, 'circle_code', v_circle.code, 'member_name', v_member.name);
end $$;

grant execute on function public.jameya_join_circle(text, text, text, numeric, numeric) to anon, authenticated;
revoke execute on function public.jameya_join_circle(text, text, text, numeric, numeric) from public;
