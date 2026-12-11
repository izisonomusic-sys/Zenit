-- Secure Maketou store credentials using Vault and expose only authenticated admin actions.

create or replace function private.zenit_save_maketou_connection(
  p_workspace_id uuid,p_store_name text,p_store_url text,p_credential text
) returns uuid
language plpgsql security definer set search_path=''
as $$
declare
 v_user uuid:=auth.uid(); v_secret uuid; v_connection uuid; v_project uuid;
 v_existing public.integration_connections%rowtype; v_name text:=left(trim(coalesce(p_store_name,'')),120);
 v_url text:=nullif(trim(coalesce(p_store_url,'')),'');
begin
 if v_user is null then raise exception 'Authentication required'; end if;
 if length(v_name)<2 or length(coalesce(p_credential,''))<16 then raise exception 'Invalid Maketou connection details'; end if;
 if v_url is not null and v_url !~ '^https://[^[:space:]]+$' then raise exception 'Invalid store URL'; end if;
 if not exists(select 1 from public.workspace_members where workspace_id=p_workspace_id and user_id=v_user and role in ('owner','admin')) then raise exception 'Administrator permission required'; end if;
 select id into v_project from public.tracked_projects where workspace_id=p_workspace_id and platform='ecommerce'::public.project_platform and name=v_name and coalesce(website_url,'')=coalesce(v_url,'') order by created_at limit 1;
 if v_project is null then
  insert into public.tracked_projects(workspace_id,name,platform,website_url,created_by) values(p_workspace_id,v_name,'ecommerce'::public.project_platform,v_url,v_user) returning id into v_project;
 end if;
 select * into v_existing from public.integration_connections where workspace_id=p_workspace_id and provider='maketou'::public.source_type order by created_at desc limit 1;
 if v_existing.id is not null and v_existing.secret_reference is not null then
  begin v_secret:=v_existing.secret_reference::uuid; perform vault.update_secret(v_secret,p_credential,'zenit:maketou:'||p_workspace_id::text,'Maketou credential');
  exception when others then v_secret:=vault.create_secret(p_credential,'zenit:maketou:'||p_workspace_id::text||':'||pg_catalog.gen_random_uuid()::text,'Maketou credential'); end;
 else
  v_secret:=vault.create_secret(p_credential,'zenit:maketou:'||p_workspace_id::text||':'||pg_catalog.gen_random_uuid()::text,'Maketou credential');
 end if;
 if v_existing.id is null then
  insert into public.integration_connections(workspace_id,project_id,provider,display_name,external_account_id,status,secret_reference,scopes,created_by,sync_status)
  values(p_workspace_id,v_project,'maketou'::public.source_type,v_name,coalesce(v_url,v_name),'connected',v_secret::text,array['cart:create','cart:read'],v_user,'pending') returning id into v_connection;
 else
  update public.integration_connections set project_id=v_project,display_name=v_name,external_account_id=coalesce(v_url,v_name),status='connected',secret_reference=v_secret::text,scopes=array['cart:create','cart:read'],sync_status='pending',last_sync_error=null,updated_at=now() where id=v_existing.id returning id into v_connection;
 end if;
 if exists(select 1 from public.data_sources where workspace_id=p_workspace_id and source='maketou'::public.source_type and config->>'provider'='maketou') then
  update public.data_sources set project_id=v_project,name=v_name,status='connected',
   config=jsonb_build_object('provider','maketou','connection_id',v_connection,'store_url',v_url,'connection_method','api_key','historical_import',false),
   updated_at=now()
  where workspace_id=p_workspace_id and source='maketou'::public.source_type and config->>'provider'='maketou';
 else
  insert into public.data_sources(workspace_id,project_id,name,source,status,config,created_by)
  values(p_workspace_id,v_project,v_name,'maketou'::public.source_type,'connected',
   jsonb_build_object('provider','maketou','connection_id',v_connection,'store_url',v_url,'connection_method','api_key','historical_import',false),v_user);
 end if;
 return v_connection;
end; $$;

create or replace function private.zenit_get_maketou_credential(p_connection_id uuid)
returns text language plpgsql security definer set search_path=''
as $$
declare v_value text;
begin
 if not exists(
  select 1 from public.integration_connections c join public.workspace_members m on m.workspace_id=c.workspace_id
  where c.id=p_connection_id and c.provider='maketou'::public.source_type and c.status='connected'
   and m.user_id=auth.uid() and m.role in ('owner','admin')
 ) then raise exception 'Not authorized'; end if;
 select d.decrypted_secret into v_value from public.integration_connections c
 join vault.decrypted_secrets d on d.id::text=c.secret_reference where c.id=p_connection_id;
 if v_value is null then raise exception 'Credential unavailable'; end if;
 return v_value;
end; $$;

create or replace function public.zenit_save_maketou_connection(
 p_workspace_id uuid,p_store_name text,p_store_url text,p_credential text
) returns uuid language plpgsql security definer set search_path=''
as $$
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 return private.zenit_save_maketou_connection(p_workspace_id,p_store_name,p_store_url,p_credential);
end; $$;

create or replace function public.zenit_get_maketou_credential(p_connection_id uuid)
returns text language plpgsql security definer set search_path=''
as $$
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 return private.zenit_get_maketou_credential(p_connection_id);
end; $$;

revoke all on function private.zenit_save_maketou_connection(uuid,text,text,text) from public,anon,authenticated;
revoke all on function private.zenit_get_maketou_credential(uuid) from public,anon,authenticated;
revoke all on function public.zenit_save_maketou_connection(uuid,text,text,text) from public,anon;
revoke all on function public.zenit_get_maketou_credential(uuid) from public,anon;
grant execute on function public.zenit_save_maketou_connection(uuid,text,text,text) to authenticated;
grant execute on function public.zenit_get_maketou_credential(uuid) to authenticated;
