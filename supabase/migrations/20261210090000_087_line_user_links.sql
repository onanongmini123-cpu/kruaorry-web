-- 087_line_user_links
-- ผูก LINE กับ "บัญชี" (ไม่ต้องมีคำขอสมัคร) เพื่อให้คนทดลองใช้ได้รับแจ้งเตือนก่อนหมดทาง LINE (10 ธ.ค. 2569)
-- - หน้าเว็บขอรหัส KL-xxxxxxxx ของตัวเอง (สุ่ม เดาไม่ได้ · ใช้ครั้งเดียว · หมดอายุ 7 วัน)
-- - ลูกค้าส่งรหัสในแชต LINE OA → line-webhook เรียก consume_line_link_code (service_role เท่านั้น)
-- - "ยกเลิกแจ้งเตือน" หรือบล็อก OA → unlink_line_user
-- - เก็บแค่ บัญชี ↔ LINE userId ไม่เก็บข้อความแชต
-- rollback: supabase/rollbacks/20261210090000_087_line_user_links.rollback.sql

create table if not exists public.line_user_links (
  user_id uuid primary key references auth.users (id) on delete cascade,
  line_user_id text not null check (line_user_id ~ '^U[0-9a-f]{32}$'),
  linked_at timestamptz not null default now(),
  unlinked_at timestamptz
);
create unique index if not exists line_user_links_active_line_idx
  on public.line_user_links (line_user_id) where unlinked_at is null;
comment on table public.line_user_links is
  '087: บัญชี ↔ LINE userId สำหรับแจ้งเตือนเรื่องบัญชีของลูกค้าเอง (เช่น ทดลองใกล้หมด) · unlinked_at = ลูกค้ายกเลิก/บล็อก · เขียนผ่าน RPC เท่านั้น';

create table if not exists public.line_link_codes (
  code text primary key check (code ~ '^KL-[A-HJ-NP-Z2-9]{8}$'),
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  used_at timestamptz
);
create index if not exists line_link_codes_user_idx on public.line_link_codes (user_id, created_at desc);
comment on table public.line_link_codes is '087: รหัสใช้ครั้งเดียวสำหรับผูก LINE กับบัญชี · หมดอายุ 7 วัน';

-- LINE ที่ขอเลิกรับแจ้งเตือน (พิมพ์ "ยกเลิกแจ้งเตือน" หรือบล็อก) — ใช้กับการผูกผ่านคำขอสมัคร (079) ด้วย
create table if not exists public.line_optouts (
  line_user_id text primary key check (line_user_id ~ '^U[0-9a-f]{32}$'),
  opted_out_at timestamptz not null default now()
);
comment on table public.line_optouts is '087: LINE userId ที่ขอเลิกรับแจ้งเตือนเรื่องบัญชี · ส่งรหัส KL- ใหม่ = รับอีกครั้ง';

alter table public.line_optouts enable row level security;
revoke all on table public.line_optouts from public, anon, authenticated;
alter table public.line_user_links enable row level security;
alter table public.line_link_codes enable row level security;
revoke all on table public.line_user_links from public, anon, authenticated;
revoke all on table public.line_link_codes from public, anon, authenticated;

-- 8 ตัวจาก A-H J-N P-Z 2-9 (ไม่มี I O 0 1 ที่สับสน) · ตัวสุ่มจาก gen_random_uuid (strong random)
create or replace function public.new_line_link_code()
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_bytes bytea;
  v_code text;
begin
  for attempt in 1..20 loop
    v_bytes := decode(replace(pg_catalog.gen_random_uuid()::text, '-', ''), 'hex');
    v_code := 'KL-';
    for i in 0..7 loop
      v_code := v_code || substr(v_alphabet, (get_byte(v_bytes, i) % 32) + 1, 1);
    end loop;
    if not exists (select 1 from public.line_link_codes c where c.code = v_code) then
      return v_code;
    end if;
  end loop;
  raise exception 'could not allocate a LINE link code';
end;
$$;
revoke all on function public.new_line_link_code() from public, anon, authenticated;

-- หน้าเว็บ: สถานะของฉัน + รหัสที่ยังใช้ได้ (สร้างใหม่ถ้าไม่มี) · ผูกแล้วไม่คืนรหัส
create or replace function public.my_line_link()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_code record;
begin
  if v_user_id is null or coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) then
    raise exception 'Authenticated member required' using errcode = '42501';
  end if;
  if exists (select 1 from public.line_user_links l where l.user_id = v_user_id and l.unlinked_at is null) then
    return jsonb_build_object('linked', true);
  end if;
  select c.code, c.expires_at into v_code
    from public.line_link_codes c
   where c.user_id = v_user_id and c.used_at is null and c.expires_at > now() + interval '1 hour'
   order by c.created_at desc limit 1;
  if not found then
    -- กันสร้างรัว: ไม่เกิน 10 รหัสต่อวันต่อบัญชี
    if (select count(*) from public.line_link_codes c where c.user_id = v_user_id and c.created_at > now() - interval '1 day') >= 10 then
      raise exception 'too many codes today';
    end if;
    insert into public.line_link_codes (code, user_id) values (public.new_line_link_code(), v_user_id)
    returning code, expires_at into v_code;
  end if;
  return jsonb_build_object('linked', false, 'code', v_code.code, 'expires_at', v_code.expires_at);
end;
$$;
revoke all on function public.my_line_link() from public, anon;
grant execute on function public.my_line_link() to authenticated;

-- line-webhook: ใช้รหัส · คืน linked / already / expired / not_found / used
create or replace function public.consume_line_link_code(p_code text, p_line_user_id text)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_row public.line_link_codes%rowtype;
begin
  if p_line_user_id !~ '^U[0-9a-f]{32}$' or p_code !~ '^KL-[A-HJ-NP-Z2-9]{8}$' then
    return 'not_found';
  end if;
  select * into v_row from public.line_link_codes c where c.code = p_code for update;
  if not found then return 'not_found'; end if;
  if exists (select 1 from public.line_user_links l where l.user_id = v_row.user_id and l.unlinked_at is null and l.line_user_id = p_line_user_id) then
    return 'already';
  end if;
  if v_row.used_at is not null then return 'used'; end if;
  if v_row.expires_at <= now() then return 'expired'; end if;
  update public.line_link_codes set used_at = now() where code = p_code;
  -- LINE นี้เคยผูกกับบัญชีอื่น → ย้ายมาบัญชีนี้ (คนเดียวกันสมัครใหม่) · บัญชีเดิมเลิกได้รับแจ้งเตือน
  update public.line_user_links set unlinked_at = now()
   where line_user_id = p_line_user_id and unlinked_at is null and user_id <> v_row.user_id;
  delete from public.line_optouts where line_user_id = p_line_user_id;
  insert into public.line_user_links (user_id, line_user_id) values (v_row.user_id, p_line_user_id)
  on conflict (user_id) do update set line_user_id = excluded.line_user_id, linked_at = now(), unlinked_at = null;
  return 'linked';
end;
$$;
revoke all on function public.consume_line_link_code(text, text) from public, anon, authenticated;
grant execute on function public.consume_line_link_code(text, text) to service_role;

-- line-webhook: "ยกเลิกแจ้งเตือน" หรือบล็อก OA · คืนจำนวนบัญชีที่ยกเลิก
create or replace function public.unlink_line_user(p_line_user_id text)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare n integer;
begin
  if p_line_user_id !~ '^U[0-9a-f]{32}$' then return 0; end if;
  update public.line_user_links set unlinked_at = now()
   where line_user_id = p_line_user_id and unlinked_at is null;
  get diagnostics n = row_count;
  insert into public.line_optouts (line_user_id) values (p_line_user_id)
  on conflict (line_user_id) do update set opted_out_at = now();
  -- นับรวมการผูกผ่านคำขอสมัคร (079) เพื่อให้ตอบลูกค้าได้ถูก
  return n + (select count(*)::int from public.line_customer_links c where c.line_user_id = p_line_user_id);
end;
$$;
revoke all on function public.unlink_line_user(text) from public, anon, authenticated;
grant execute on function public.unlink_line_user(text) to service_role;
