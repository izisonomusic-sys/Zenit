create table if not exists public.social_posts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  title text not null,
  caption text not null default '',
  platforms text[] not null default '{}',
  media_urls jsonb not null default '[]'::jsonb,
  status text not null default 'draft' check (status in ('draft','scheduled','published','failed','cancelled')),
  scheduled_at timestamptz,
  timezone text not null default 'Africa/Lome',
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint social_posts_scheduled_at_required check (status <> 'scheduled' or scheduled_at is not null)
);
create index if not exists social_posts_workspace_scheduled_idx on public.social_posts (workspace_id, scheduled_at);
create index if not exists social_posts_workspace_status_created_idx on public.social_posts (workspace_id, status, created_at desc);
alter table public.social_posts enable row level security;
drop policy if exists social_posts_member_select on public.social_posts;
create policy social_posts_member_select on public.social_posts for select to authenticated using (exists (select 1 from public.workspace_members m where m.workspace_id=social_posts.workspace_id and m.user_id=(select auth.uid())));
drop policy if exists social_posts_member_insert on public.social_posts;
create policy social_posts_member_insert on public.social_posts for insert to authenticated with check (created_by=(select auth.uid()) and exists (select 1 from public.workspace_members m where m.workspace_id=social_posts.workspace_id and m.user_id=(select auth.uid())));
drop policy if exists social_posts_member_update on public.social_posts;
create policy social_posts_member_update on public.social_posts for update to authenticated using (exists (select 1 from public.workspace_members m where m.workspace_id=social_posts.workspace_id and m.user_id=(select auth.uid()))) with check (created_by=(select auth.uid()) and exists (select 1 from public.workspace_members m where m.workspace_id=social_posts.workspace_id and m.user_id=(select auth.uid())));
drop policy if exists social_posts_member_delete on public.social_posts;
create policy social_posts_member_delete on public.social_posts for delete to authenticated using (exists (select 1 from public.workspace_members m where m.workspace_id=social_posts.workspace_id and m.user_id=(select auth.uid())));
grant select, insert, update, delete on public.social_posts to authenticated;
