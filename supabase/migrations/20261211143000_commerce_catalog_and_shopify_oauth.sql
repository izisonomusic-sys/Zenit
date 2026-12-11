-- Commerce catalog and Shopify authorization support for ZENIT.

create table if not exists public.commerce_products (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  connection_id uuid not null references public.integration_connections(id) on delete cascade,
  external_product_id text not null,
  name text not null,
  product_type text,
  product_status text,
  price numeric(14,2),
  currency text,
  public_url text,
  image_url text,
  inventory_quantity integer,
  payload jsonb not null default '{}'::jsonb,
  synced_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (connection_id, external_product_id)
);

create index if not exists commerce_products_workspace_name_idx
  on public.commerce_products(workspace_id, name);
create index if not exists commerce_products_connection_status_idx
  on public.commerce_products(connection_id, product_status);

alter table public.commerce_products enable row level security;
drop policy if exists commerce_products_member_all on public.commerce_products;
create policy commerce_products_member_all on public.commerce_products
  for all to authenticated
  using (
    exists (
      select 1 from public.workspace_members m
      where m.workspace_id = commerce_products.workspace_id
        and m.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.workspace_members m
      where m.workspace_id = commerce_products.workspace_id
        and m.user_id = (select auth.uid())
    )
  );
grant select, insert, update, delete on public.commerce_products to authenticated;

create or replace function private.zenit_create_oauth_state(p_state_hash text, p_provider text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_workspace uuid;
  v_id uuid;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if p_provider not in ('ga4','google_ads','youtube','instagram','facebook','meta_ads','tiktok','linkedin','shopify') then
    raise exception 'Unsupported OAuth provider';
  end if;
  if p_state_hash !~ '^[a-f0-9]{64}$' then raise exception 'Invalid OAuth state'; end if;
  select workspace_id into v_workspace
  from public.workspace_members
  where user_id = v_user and role in ('owner','admin')
  limit 1;
  if v_workspace is null then raise exception 'Workspace administrator permission required'; end if;
  delete from public.zenit_oauth_states where expires_at < now();
  insert into public.zenit_oauth_states(state_hash,provider,workspace_id,user_id)
  values(p_state_hash,p_provider,v_workspace,v_user)
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function private.zenit_consume_oauth_state(p_state_hash text, p_provider text)
returns table(workspace_id uuid, user_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if p_provider not in ('ga4','google_ads','youtube','instagram','facebook','meta_ads','tiktok','linkedin','shopify') then
    raise exception 'Unsupported OAuth provider';
  end if;
  return query
  delete from public.zenit_oauth_states s
  where s.state_hash = p_state_hash
    and s.provider = p_provider
    and s.user_id = v_user
    and s.expires_at > now()
  returning s.workspace_id,s.user_id;
  if not found then raise exception 'OAuth state expired or invalid'; end if;
end;
$$;

create or replace function private.zenit_save_oauth_connection(
  p_workspace_id uuid,
  p_provider text,
  p_display_name text,
  p_external_account_id text,
  p_scopes text[],
  p_token_payload jsonb
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_provider public.source_type;
  v_id uuid;
  v_secret_id uuid;
  v_existing public.integration_connections%rowtype;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if p_provider not in ('ga4','google_ads','youtube','instagram','facebook','meta_ads','tiktok','linkedin','shopify') then
    raise exception 'Unsupported OAuth provider';
  end if;
  if p_token_payload is null or p_token_payload = '{}'::jsonb then raise exception 'OAuth token payload is empty'; end if;
  if not exists (
    select 1 from public.workspace_members
    where workspace_id = p_workspace_id and user_id = v_user and role in ('owner','admin')
  ) then raise exception 'Workspace administrator permission required'; end if;

  v_provider := p_provider::public.source_type;
  select * into v_existing
  from public.integration_connections
  where workspace_id = p_workspace_id and provider = v_provider
  order by created_at desc limit 1;

  if v_existing.id is not null and v_existing.secret_reference is not null then
    begin
      v_secret_id := v_existing.secret_reference::uuid;
      perform vault.update_secret(
        v_secret_id,
        p_token_payload::text,
        'zenit:'||p_provider||':'||coalesce(p_external_account_id,'account'),
        'OAuth tokens stored by ZENIT'
      );
    exception when others then
      v_secret_id := vault.create_secret(
        p_token_payload::text,
        'zenit:'||p_provider||':'||coalesce(p_external_account_id,'account'),
        'OAuth tokens stored by ZENIT'
      );
    end;
  else
    v_secret_id := vault.create_secret(
      p_token_payload::text,
      'zenit:'||p_provider||':'||coalesce(p_external_account_id,'account'),
      'OAuth tokens stored by ZENIT'
    );
  end if;

  if v_existing.id is not null then
    update public.integration_connections
    set display_name = p_display_name,
        external_account_id = p_external_account_id,
        status = 'connected',
        secret_reference = v_secret_id::text,
        scopes = coalesce(p_scopes,'{}'::text[]),
        updated_at = now()
    where id = v_existing.id returning id into v_id;
  else
    insert into public.integration_connections(
      workspace_id,provider,display_name,external_account_id,status,secret_reference,scopes,created_by
    )
    values(
      p_workspace_id,v_provider,p_display_name,p_external_account_id,'connected',
      v_secret_id::text,coalesce(p_scopes,'{}'::text[]),v_user
    )
    returning id into v_id;
  end if;

  if exists (
    select 1 from public.data_sources
    where workspace_id = p_workspace_id and source = v_provider and config->>'provider' = p_provider
  ) then
    update public.data_sources
    set name = p_display_name,
        status = 'pending',
        config = jsonb_build_object(
          'provider',p_provider,
          'oauth_authorized',true,
          'connection_id',v_id,
          'external_account_id',p_external_account_id,
          'sync_status','not_configured'
        ),
        updated_at = now()
    where workspace_id = p_workspace_id and source = v_provider and config->>'provider' = p_provider;
  else
    insert into public.data_sources(workspace_id,name,source,status,config,created_by)
    values(
      p_workspace_id,p_display_name,v_provider,'pending',
      jsonb_build_object(
        'provider',p_provider,
        'oauth_authorized',true,
        'connection_id',v_id,
        'external_account_id',p_external_account_id,
        'sync_status','not_configured'
      ),
      v_user
    );
  end if;
  return v_id;
end;
$$;
