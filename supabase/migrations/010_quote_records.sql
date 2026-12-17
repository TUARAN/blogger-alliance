-- 商务报价与议价记录：整份业务数据在浏览器端用站长设备公钥加密后写入 cipher。
-- 数据库、Worker、日志只能看到密文信封与少量非金额状态元数据。
-- 仅 service_role 可直接读写；Worker 仅对 admin(owner) 暴露接口。

create table if not exists public.quote_records (
  id text primary key,
  status text not null default 'draft'
    check (status in ('draft', 'quoted', 'negotiating', 'won', 'cancelled', 'expired')),
  revision integer not null default 1 check (revision > 0),
  cipher text not null default '',
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_quote_records_updated_at
  on public.quote_records(updated_at desc);

create index if not exists idx_quote_records_status
  on public.quote_records(status);

alter table public.quote_records enable row level security;

revoke all on table public.quote_records from public, anon, authenticated;
grant select, insert, update, delete on table public.quote_records to service_role;

-- 不创建 authenticated 的 RLS policy：登录用户的直接表访问在授权层已被拒绝。

create or replace function public.get_internal_data_counts()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'deals', (select count(*) from public.commercial_deals),
    'reports', (select count(*) from public.promotion_reports),
    'annualReports', (select count(*) from public.annual_reports),
    'opsSupportSummaries', (select count(*) from public.ops_support_summaries),
    'quoteRecords', (select count(*) from public.quote_records)
  )
$$;

revoke all on function public.get_internal_data_counts() from public, anon, authenticated;
grant execute on function public.get_internal_data_counts() to service_role;
