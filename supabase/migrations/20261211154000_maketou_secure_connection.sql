-- Secure Maketou API key storage and store-level connection.

create or replace function private.zenit_save_maketou_connection(
  p_workspace_id uuid,
  p_store_name text,
  p_store_url text,
  p_api_key text
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_name text := left(trim(coalesce(p_store_name,'')),120);
  v_url text := nullif(trim(coalesce(p_store_url,'')),'');
  v_secret_id uuid;
  v_connection_id uuid;
  v_project_id uuid;
  v_existing public.integration_connections%rowtype;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if length(v_name)<2 then raise exception 'A store name is required'; end if;
  if length(coalesce(p_api_key,''))<16 then raise exception 'Invalid Maketou API key'; end if;
  if v_url is not null and v_url !~ '^https://[^[:space:]]+$' then raise exception 'Invalid store URL'; end if;
  if not exists (
    select 1 from public.workspace_members
    where workspace_id=p_workspace_id and user_id=v_user and role in ('owner','admin')
  ) then raise exception 'Workspace administrator permission required'; end if;

  select id into v_project_id
  from public.tracked_projects
  where workspace_id=p_workspace_id
    and platform='ecommerce'::public.project_platform
    and name=v_name
    and coalesce(website_url,'')=coalesce(v_url,'')
  order by created_at
  limit 1;

  if v_project_id is null then
    insert into public.tracked_projects(workspace_id,name,platform,website_url,created_by)
    values(p_workspace_id,v_name,'ecommerce'::public.project_platform,v_url,v_user)
    returning id into v_project_id;
  end if;

  select * into v_existing
  from public.integration_connections
  where workspace_id=p_workspace_id
    and provider='maketou'::public.source_type
  order by created_at desc
  limit 1;

  if v_existing.id is not null and v_existing.secret_reference is not null then
    begin
      v_secret_id := v_existing.secret_reference::uuid;
      perform vault.update_secret(
        v_secret_id,
        p_api_key,
        'zenit:maketou:'||p_workspace_id::text,
        'Maketou API key stored by ZENIT'
      );
    exception when others then
      v_secret_id := vault.create_secret(
        p_api_key,
        'zenit:maketou:'||p_workspace_id::text||':'||gen_random_uuid()::text,
        'Maketou API key stored by ZENIT'
      );
    end;
  else
    v_secret_id := vault.create_secret(
      p_api_key,
      'zenit:maketou:'||p_workspace_id::text||':'||gen_random_uuid()::text,
      'Maketou API key stored by ZENIT'
    );
  end if;

  if v_existing.id is not null then
    update public.integration_connections
    set project_id=v_project_id,
        display_name=v_name,
        external_account_id=coalesce(v_url,v_name),
        status='connected',
        sync_status='pending',
        last_sync_error=null,
        secret_reference=v_secret_id::text,
        scopes=array['cart:create','cart:read'],
        updated_at=now()
    where id=v_existing.id
    returning id into v_connection_id;
  else
    insert into public.integration_connections(
      workspace_id,project_id,provider,display_name,external_account_id,status,
      secret_reference,scopes,created_by,sync_status
    )
    values(
      p_workspace_id,v_project_id,'maketou'::public.source_type,v_name,
      coalesce(v_url,v_name),'connected',v_secret_id::text,
      array['cart:create','cart:read'],v_user,'pending'
    )
    returning id into v_connection_id;
  end if;

  if exists (
    select 1 from public.data_sources
    where workspace_id=p_workspace_id
      and source='maketou'::public.source_type
      and config->>'provider'='maketou'
  ) then
    update public.data_sources
    set project_id=v_project_id,
        name=v_name,
        status='connected',
        config=jsonb_build_object(
          'provider','maketou',
          'connection_id',v_connection_id,
          'store_url',v_url,
          'connection_method','api_key',
          'capabilities',jsonb_build_array('create_cart','retrieve_cart'),
          'historical_import',false
        ),
        updated_at=now()
    where workspace_id=p_workspace_id
      and source='maketou'::public.source_type
      and config->>'provider'='maketou';
  else
    insert into public.data_sources(workspace_id,project_id,name,source,status,config,created_by)
    values(
      p_workspace_id,v_project_id,v_name,'maketou'::public.source_type,'connected',
      jsonb_build_object(
        'provider','maketou',
        'connection_id',v_connection_id,
        'store_url',v_url,
        'connection_method','api_key',
        'capabilities',jsonb_build_array('create_cart','retrieve_cart'),
        'historical_import',false
      ),
      v_user
    );
  end if;
  return v_connection_id;
end;
$$;

create or replace function public.zenit_save_maketou_connection(
  p_workspace_id uuid,
  p_store_name text,
  p_store_url text,
  p_api_key text
) returns uuid
language sql
security definer
set search_path = ''
as $$
  select private.zenit_save_maketou_connection(p_workspace_id,p_store_name,p_store_url,p_api_key);
$$;

revoke all on function private.zenit_save_maketou_connection(uuid,text,text,text) from public,anon,authenticated;
revoke all on function public.zenit_save_maketou_connection(uuid,text,text,text) from public,anon;
grant execute on function public.zenit_save_maketou_connection(uuid,text,text,text) to authenticated;

create or replace function private.zenit_get_maketou_secret(p_connection_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret text;
begin
  if not exists (
    select 1 from public.integration_connections c
    join public.workspace_members m on m.workspace_id=c.workspace_id
    where c.id=p_connection_id
      and c.provider='maketou'::public.source_type
      and c.status='connected'
      and m.user_id=auth.uid()
      and m.role in ('owner','admin')
  ) then raise exception 'Not authorized to access this integration'; end if;

  select d.decrypted_secret into v_secret
  from public.integration_connections c
  join vault.decrypted_secrets d on d.id::text=c.secret_reference
  where c.id=p_connection_id;
  if v_secret is null then raise exception 'Integration credential unavailable'; end if;
  return v_secret;
end;
$$;

create or replace function public.zenit_get_maketou_secret(p_connection_id uuid)
returns text
language sql
security definer
set search_path = ''
as $$
  select private.zenit_get_maketou_secret(p_connection_id);
$$;

revoke all on function private.zenit_get_maketou_secret(uuid) from public,anon,authenticated;
revoke all on function public.zenit_get_maketou_secret(uuid) from public,anon;
grant execute on function public.zenit_get_maketou_secret(uuid) to authenticated;
