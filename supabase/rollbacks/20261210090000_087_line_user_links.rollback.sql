-- rollback 087: ลบการผูก LINE กับบัญชี (การผูกกับคำขอ line_customer_links ของ 079 ไม่กระทบ)
drop function if exists public.unlink_line_user(text);
drop function if exists public.consume_line_link_code(text, text);
drop function if exists public.my_line_link();
drop function if exists public.new_line_link_code();
drop table if exists public.line_link_codes;
drop table if exists public.line_user_links;
drop table if exists public.line_optouts;
