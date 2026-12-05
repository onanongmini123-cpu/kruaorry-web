-- 079_line_customer_links
-- จำ LINE ของลูกค้าที่ส่งรหัสคำขอ (KA-xxxxxxxx) มาในแชต @202btsbl
-- แล้วแจ้ง "เปิดสิทธิ์แล้ว" เมื่อคำขอถูกอนุมัติ
-- ไม่แตะข้อมูลเดิม · ตารางใหม่อ่าน/เขียนได้เฉพาะ service role (ไม่มี policy)
-- rollback:
--   drop trigger if exists trg_line_alert_request_approved on public.upgrade_requests;
--   drop table if exists public.line_customer_links;

create table if not exists public.line_customer_links (
  request_id uuid primary key references public.upgrade_requests(id) on delete cascade,
  line_user_id text not null check (line_user_id ~ '^U[0-9a-f]{32}$'),
  linked_at timestamptz not null default now(),
  approved_notice_sent_at timestamptz
);
comment on table public.line_customer_links is
  'LINE userId ที่ลูกค้าส่งรหัสคำขอมาในแชต OA (079). เขียนโดย Edge Function line-webhook เท่านั้น. ใช้ส่งข้อความเปิดสิทธิ์.';

alter table public.line_customer_links enable row level security;
revoke all on table public.line_customer_links from anon, authenticated;

drop trigger if exists trg_line_alert_request_approved on public.upgrade_requests;
create trigger trg_line_alert_request_approved
  after update of status on public.upgrade_requests
  for each row
  when (old.status is distinct from 'approved' and new.status = 'approved')
  execute function public.line_owner_alert_notify('request_approved');
