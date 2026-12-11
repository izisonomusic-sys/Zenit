create table if not exists private.zenit_chariow_mcp_oauth_states (
  state_hash text primary key check (state_hash ~ '^[a-f0-9]{64}$'),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null,
  metadata jsonb not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '10 minutes'
);

create index if not exists zenit_chariow_mcp_oauth_states_expires_idx
  on private.zenit_chariow_mcp_oauth_states(expires_at);

alter table private.zenit_chariow_mcp_oauth_states enable row level security;
revoke all on table private.zenit_chariow_mcp_oauth_states from public, anon, authenticated;

create or replace function private.zenit_create_chariow_mcp_oauth_state(
  p_state_hash text,
  p_metadata jsonb
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_workspace uuid;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if p_state_hash !~ '^[a-f0-9]{64}$' then raise exception 'Invalid OAuth state'; end if;
  if p_metadata is null or jsonb_typeof(p_metadata) <> 'object' then raise exception 'Invalid OAuth metadata'; end if;

  select workspace_id into v_workspace
  from public.workspace_members
  where user_id = v_user and role in ('owner','admin')
  order by created_at
  limit 1;

  if v_workspace is null then raise exception 'Workspace administrator permission required'; end if;

  delete from private.zenit_chariow_mcp_oauth_states where expires_at < now();

  insert into private.zenit_chariow_mcp_oauth_states(state_hash, workspace_id, user_id, metadata)
  values (p_state_hash, v_workspace, v_user, p_metadata);
end;
$$;

create or replace function public.zenit_create_chariow_mcp_oauth_state(
  p_state_hash text,
  p_metadata jsonb
) returns void
language sql
set search_path = ''
as $$
  select private.zenit_create_chariow_mcp_oauth_state(p_state_hash, p_metadata);
$$;

revoke all on function public.zenit_create_chariow_mcp_oauth_state(text, jsonb) from public, anon;
grant execute on function public.zenit_create_chariow_mcp_oauth_state(text, jsonb) to authenticated;

create or replace function private.zenit_consume_chariow_mcp_oauth_state(p_state_hash text)
returns table(workspace_id uuid, user_id uuid, metadata jsonb)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'Authentication required'; end if;

  return query
  delete from private.zenit_chariow_mcp_oauth_states s
  where s.state_hash = p_state_hash
    and s.user_id = v_user
    and s.expires_at > now()
  returning s.workspace_id, s.user_id, s.metadata;

  if not found then raise exception 'OAuth state expired or invalid'; end if;
end;
$$;

create or replace function public.zenit_consume_chariow_mcp_oauth_state(p_state_hash text)
returns table(workspace_id uuid, user_id uuid, metadata jsonb)
language sql
set search_path = ''
as $$
  select * from private.zenit_consume_chariow_mcp_oauth_state(p_state_hash);
$$;

revoke all on function public.zenit_consume_chariow_mcp_oauth_state(text) from public, anon;
grant execute on function public.zenit_consume_chariow_mcp_oauth_state(text) to authenticated;

create or replace function private.zenit_save_chariow_mcp_connection(
  p_workspace_id uuid,
  p_scopes text[],
  p_token_payload jsonb
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_project_id uuid;
  v_connection_id uuid;
  v_secret_id uuid;
  v_existing public.integration_connections%rowtype;
  v_display_name text := 'Chariow · OAuth sécurisé';
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if p_token_payload is null or p_token_payload->>'auth_type' <> 'mcp_oauth'
     or coalesce(p_token_payload->>'access_token','') = '' then
    raise exception 'Chariow OAuth token payload is invalid';
  end if;

  if not exists (
    select 1 from public.workspace_members
    where workspace_id = p_workspace_id and user_id = v_user and role in ('owner','admin')
  ) then raise exception 'Workspace administrator permission required'; end if;

  select id into v_project_id
  from public.tracked_projects
  where workspace_id = p_workspace_id
    and name = 'ZENIT · Chariow'
    and platform = 'ecommerce'
    and is_active = true
  order by created_at
  limit 1;

  if v_project_id is null then
    insert into public.tracked_projects(workspace_id,name,platform,created_by)
    values(p_workspace_id,'ZENIT · Chariow','ecommerce',v_user)
    returning id into v_project_id;
  end if;

  select * into v_existing
  from public.integration_connections
  where workspace_id = p_workspace_id
    and provider = 'chariow'::public.source_type
  order by created_at desc
  limit 1;

  if v_existing.id is not null and v_existing.secret_reference is not null then
    begin
      v_secret_id := v_existing.secret_reference::uuid;
      perform vault.update_secret(
        v_secret_id,
        p_token_payload::text,
        'zenit:chariow:mcp-oauth',
        'Chariow MCP OAuth tokens stored by ZENIT'
      );
    exception when others then
      v_secret_id := vault.create_secret(
        p_token_payload::text,
        'zenit:chariow:mcp-oauth',
        'Chariow MCP OAuth tokens stored by ZENIT'
      );
    end;
  else
    v_secret_id := vault.create_secret(
      p_token_payload::text,
      'zenit:chariow:mcp-oauth',
      'Chariow MCP OAuth tokens stored by ZENIT'
    );
  end if;

  if v_existing.id is not null then
    update public.integration_connections
    set project_id = v_project_id,
        display_name = v_display_name,
        external_account_id = 'chariow-mcp',
        status = 'connected',
        sync_status = 'pending',
        secret_reference = v_secret_id::text,
        scopes = coalesce(p_scopes, '{}'::text[]),
        next_sync_at = now(),
        updated_at = now()
    where id = v_existing.id
    returning id into v_connection_id;
  else
    insert into public.integration_connections(
      workspace_id, project_id, provider, display_name, external_account_id,
      status, secret_reference, scopes, created_by, sync_status, next_sync_at
    )
    values(
      p_workspace_id, v_project_id, 'chariow'::public.source_type, v_display_name,
      'chariow-mcp', 'connected', v_secret_id::text,
      coalesce(p_scopes, '{}'::text[]), v_user, 'pending', now()
    )
    returning id into v_connection_id;
  end if;

  if exists (
    select 1 from public.data_sources
    where workspace_id = p_workspace_id
      and source = 'chariow'::public.source_type
      and config->>'provider' = 'chariow'
  ) then
    update public.data_sources
    set project_id = v_project_id,
        name = v_display_name,
        status = 'pending',
        config = jsonb_build_object(
          'provider','chariow',
          'oauth_authorized',true,
          'connection_method','mcp_oauth',
          'connection_id',v_connection_id,
          'external_account_id','chariow-mcp',
          'sync_status','pending'
        ),
        updated_at = now()
    where workspace_id = p_workspace_id
      and source = 'chariow'::public.source_type
      and config->>'provider' = 'chariow';
  else
    insert into public.data_sources(
      workspace_id,project_id,name,source,status,config,created_by
    )
    values(
      p_workspace_id,v_project_id,v_display_name,'chariow'::public.source_type,'pending',
      jsonb_build_object(
        'provider','chariow',
        'oauth_authorized',true,
        'connection_method','mcp_oauth',
        'connection_id',v_connection_id,
        'external_account_id','chariow-mcp',
        'sync_status','pending'
      ),
      v_user
    );
  end if;

  return v_connection_id;
end;
$$;

create or replace function public.zenit_save_chariow_mcp_connection(
  p_workspace_id uuid,
  p_scopes text[],
  p_token_payload jsonb
) returns uuid
language sql
set search_path = ''
as $$
  select private.zenit_save_chariow_mcp_connection(p_workspace_id,p_scopes,p_token_payload);
$$;

revoke all on function public.zenit_save_chariow_mcp_connection(uuid,text[],jsonb) from public, anon;
grant execute on function public.zenit_save_chariow_mcp_connection(uuid,text[],jsonb) to authenticated;
