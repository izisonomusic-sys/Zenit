-- Assign newly authorized accounts to an analytics project and enable Shopify commerce sync.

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
  v_project_id uuid;
  v_project_name text;
  v_project_platform public.project_platform;
  v_project_url text;
  v_shop_domain text;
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

  if p_provider = 'shopify' then
    v_shop_domain := lower(trim(coalesce(p_token_payload->>'shop_domain','')));
    if v_shop_domain !~ '^[a-z0-9][a-z0-9-]*\.myshopify\.com$' then
      raise exception 'Invalid Shopify shop domain';
    end if;
    v_project_name := coalesce(nullif(trim(p_display_name),''),v_shop_domain);
    v_project_platform := 'ecommerce'::public.project_platform;
    v_project_url := 'https://'||v_shop_domain;
  elsif p_provider in ('instagram','facebook','tiktok','youtube','linkedin') then
    v_project_name := 'ZENIT · Réseaux sociaux';
    v_project_platform := 'other'::public.project_platform;
    v_project_url := null;
  else
    v_project_name := 'ZENIT · Analytics & publicité';
    v_project_platform := 'website'::public.project_platform;
    v_project_url := null;
  end if;

  select id into v_project_id
  from public.tracked_projects
  where workspace_id = p_workspace_id
    and name = v_project_name
    and platform = v_project_platform
    and is_active = true
    and (v_project_url is null or website_url = v_project_url)
  order by created_at
  limit 1;

  if v_project_id is null then
    insert into public.tracked_projects(workspace_id,name,platform,website_url,created_by)
    values(p_workspace_id,v_project_name,v_project_platform,v_project_url,v_user)
    returning id into v_project_id;
  end if;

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
    set project_id = v_project_id,
        display_name = p_display_name,
        external_account_id = p_external_account_id,
        status = 'connected',
        sync_status = 'pending',
        secret_reference = v_secret_id::text,
        scopes = coalesce(p_scopes,'{}'::text[]),
        next_sync_at = now(),
        updated_at = now()
    where id = v_existing.id returning id into v_id;
  else
    insert into public.integration_connections(
      workspace_id,project_id,provider,display_name,external_account_id,status,
      secret_reference,scopes,created_by,sync_status,next_sync_at
    )
    values(
      p_workspace_id,v_project_id,v_provider,p_display_name,p_external_account_id,'connected',
      v_secret_id::text,coalesce(p_scopes,'{}'::text[]),v_user,'pending',now()
    )
    returning id into v_id;
  end if;

  if exists (
    select 1 from public.data_sources
    where workspace_id = p_workspace_id and source = v_provider and config->>'provider' = p_provider
  ) then
    update public.data_sources
    set project_id = v_project_id,
        name = p_display_name,
        status = 'pending',
        config = jsonb_build_object(
          'provider',p_provider,
          'oauth_authorized',true,
          'connection_id',v_id,
          'external_account_id',p_external_account_id,
          'sync_status','pending'
        ),
        updated_at = now()
    where workspace_id = p_workspace_id and source = v_provider and config->>'provider' = p_provider;
  else
    insert into public.data_sources(workspace_id,project_id,name,source,status,config,created_by)
    values(
      p_workspace_id,v_project_id,p_display_name,v_provider,'pending',
      jsonb_build_object(
        'provider',p_provider,
        'oauth_authorized',true,
        'connection_id',v_id,
        'external_account_id',p_external_account_id,
        'sync_status','pending'
      ),
      v_user
    );
  end if;
  return v_id;
end;
$$;

create or replace function private.zenit_claim_due_oauth_syncs()
returns table(
  connection_id uuid,
  workspace_id uuid,
  project_id uuid,
  provider text,
  external_account_id text,
  display_name text,
  token_payload jsonb
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_headers jsonb;
  v_expected text;
  v_supplied text;
begin
  v_headers := coalesce(nullif(current_setting('request.headers',true),''),'{}')::jsonb;
  v_supplied := v_headers->>'x-zenit-cron-secret';
  select ds.decrypted_secret into v_expected
  from vault.decrypted_secrets ds
  where ds.name='zenit_cron_secret'
  limit 1;
  if v_expected is null or v_supplied is null or v_supplied is distinct from v_expected then
    raise exception 'Unauthorized cron request' using errcode='42501';
  end if;
  return query
  with due as (
    select c.id
    from public.integration_connections c
    where c.status='connected'
      and c.sync_status not in ('disabled','needs_setup')
      and (c.next_sync_at is null or c.next_sync_at<=now())
      and c.project_id is not null
      and c.provider::text in ('ga4','youtube','instagram','facebook','meta_ads','tiktok','google_ads','shopify')
    order by coalesce(c.next_sync_at,'-infinity'::timestamptz),c.created_at
    for update skip locked
    limit 25
  ), claimed as (
    update public.integration_connections c
    set sync_status='running',
        next_sync_at=now()+interval '20 minutes',
        last_sync_error=null,
        updated_at=now()
    from due
    where c.id=due.id
    returning c.*
  )
  select c.id,c.workspace_id,c.project_id,c.provider::text,c.external_account_id,c.display_name,ds.decrypted_secret::jsonb
  from claimed c
  join vault.decrypted_secrets ds on ds.id=c.secret_reference::uuid;
end;
$$;

create or replace function private.zenit_write_integration_metrics(p_connection_id uuid,p_metrics jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_headers jsonb;
  v_expected text;
  v_supplied text;
  v_conn public.integration_connections%rowtype;
  v_item jsonb;
  v_count integer := 0;
  v_key text;
  v_date date;
  v_value numeric;
  v_dims jsonb;
begin
  v_headers := coalesce(nullif(current_setting('request.headers',true),''),'{}')::jsonb;
  v_supplied := v_headers->>'x-zenit-cron-secret';
  select ds.decrypted_secret into v_expected from vault.decrypted_secrets ds where ds.name='zenit_cron_secret' limit 1;
  if v_expected is null or v_supplied is null or v_supplied is distinct from v_expected then
    raise exception 'Unauthorized cron request' using errcode='42501';
  end if;
  select * into v_conn from public.integration_connections where id=p_connection_id and status='connected' for update;
  if v_conn.id is null or v_conn.project_id is null then raise exception 'Integration connection has no tracked project'; end if;
  if jsonb_typeof(p_metrics)<>'array' or jsonb_array_length(p_metrics)>1000 then raise exception 'Invalid metrics batch'; end if;
  for v_item in select value from jsonb_array_elements(p_metrics) loop
    v_key := left(trim(coalesce(v_item->>'metric_key','')),100);
    v_date := (v_item->>'metric_date')::date;
    v_value := (v_item->>'metric_value')::numeric;
    v_dims := case when jsonb_typeof(v_item->'dimensions')='object' then v_item->'dimensions' else '{}'::jsonb end;
    if v_key='' or v_value is null or abs(v_value)>1e15 then raise exception 'Invalid metric row'; end if;
    insert into public.daily_metrics(workspace_id,project_id,metric_key,metric_date,metric_value,dimensions)
    values(v_conn.workspace_id,v_conn.project_id,v_key,v_date,v_value,v_dims)
    on conflict(project_id,metric_key,metric_date,dimensions) do update set metric_value=excluded.metric_value;
    v_count := v_count + 1;
  end loop;
  update public.integration_connections
  set sync_status='success',last_sync_error=null,last_synced_at=now(),next_sync_at=now()+interval '30 minutes',updated_at=now()
  where id=p_connection_id;
  update public.data_sources
  set status='connected',last_synced_at=now(),config=config||jsonb_build_object('sync_status','success','last_synced_at',now())
  where workspace_id=v_conn.workspace_id and config->>'connection_id'=p_connection_id::text;
  insert into public.integration_sync_runs(workspace_id,connection_id,provider,status,metrics_written,finished_at)
  values(v_conn.workspace_id,p_connection_id,v_conn.provider::text,'succeeded',v_count,now());
  return v_count;
end;
$$;

create or replace function private.zenit_write_commerce_snapshot(
  p_connection_id uuid,
  p_products jsonb,
  p_sales jsonb
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_headers jsonb;
  v_expected text;
  v_supplied text;
  v_conn public.integration_connections%rowtype;
  v_product jsonb;
  v_sale jsonb;
  v_products_count integer := 0;
  v_sales_count integer := 0;
  v_external_id text;
  v_amount numeric;
begin
  v_headers := coalesce(nullif(current_setting('request.headers',true),''),'{}')::jsonb;
  v_supplied := v_headers->>'x-zenit-cron-secret';
  select ds.decrypted_secret into v_expected
  from vault.decrypted_secrets ds where ds.name='zenit_cron_secret' limit 1;
  if v_expected is null or v_supplied is null or v_supplied is distinct from v_expected then
    raise exception 'Unauthorized cron request' using errcode='42501';
  end if;

  select * into v_conn
  from public.integration_connections
  where id=p_connection_id and provider='shopify'::public.source_type and status='connected'
  for update;
  if v_conn.id is null or v_conn.project_id is null then raise exception 'Shopify connection is not ready'; end if;
  if jsonb_typeof(p_products)<>'array' or jsonb_array_length(p_products)>2000 then raise exception 'Invalid product batch'; end if;
  if jsonb_typeof(p_sales)<>'array' or jsonb_array_length(p_sales)>2000 then raise exception 'Invalid sales batch'; end if;

  for v_product in select value from jsonb_array_elements(p_products) loop
    v_external_id := left(trim(coalesce(v_product->>'external_product_id','')),200);
    if v_external_id='' or length(trim(coalesce(v_product->>'name','')))<1 then raise exception 'Invalid commerce product'; end if;
    insert into public.commerce_products(
      workspace_id,connection_id,external_product_id,name,product_type,product_status,
      price,currency,public_url,image_url,inventory_quantity,payload,synced_at
    )
    values(
      v_conn.workspace_id,p_connection_id,v_external_id,left(v_product->>'name',300),
      nullif(left(v_product->>'product_type',100),''),nullif(left(v_product->>'product_status',80),''),
      nullif(v_product->>'price','')::numeric,nullif(left(v_product->>'currency',8),''),
      nullif(left(v_product->>'public_url',2048),''),nullif(left(v_product->>'image_url',2048),''),
      nullif(v_product->>'inventory_quantity','')::integer,
      case when jsonb_typeof(v_product->'payload')='object' then v_product->'payload' else '{}'::jsonb end,
      now()
    )
    on conflict(connection_id,external_product_id) do update set
      name=excluded.name,product_type=excluded.product_type,product_status=excluded.product_status,
      price=excluded.price,currency=excluded.currency,public_url=excluded.public_url,
      image_url=excluded.image_url,inventory_quantity=excluded.inventory_quantity,
      payload=excluded.payload,synced_at=now();
    v_products_count := v_products_count + 1;
  end loop;

  for v_sale in select value from jsonb_array_elements(p_sales) loop
    v_external_id := left(trim(coalesce(v_sale->>'external_sale_id','')),200);
    if v_external_id='' then raise exception 'Invalid commerce sale'; end if;
    v_amount := nullif(v_sale->>'amount','')::numeric;
    insert into public.commerce_sales(
      workspace_id,connection_id,external_sale_id,sale_status,payment_status,amount,
      currency,channel,product_id,product_name,product_type,external_created_at,
      external_completed_at,payload,synced_at
    )
    values(
      v_conn.workspace_id,p_connection_id,v_external_id,
      left(coalesce(v_sale->>'sale_status','unknown'),80),
      nullif(left(v_sale->>'payment_status',80),''),
      v_amount,nullif(left(v_sale->>'currency',8),''),
      nullif(left(v_sale->>'channel',100),''),
      nullif(left(v_sale->>'product_id',200),''),
      nullif(left(v_sale->>'product_name',300),''),
      nullif(left(v_sale->>'product_type',100),''),
      nullif(v_sale->>'external_created_at','')::timestamptz,
      nullif(v_sale->>'external_completed_at','')::timestamptz,
      case when jsonb_typeof(v_sale->'payload')='object' then v_sale->'payload' else '{}'::jsonb end,
      now()
    )
    on conflict(connection_id,external_sale_id) do update set
      sale_status=excluded.sale_status,payment_status=excluded.payment_status,
      amount=excluded.amount,currency=excluded.currency,channel=excluded.channel,
      product_id=excluded.product_id,product_name=excluded.product_name,
      product_type=excluded.product_type,external_created_at=excluded.external_created_at,
      external_completed_at=excluded.external_completed_at,payload=excluded.payload,synced_at=now();
    v_sales_count := v_sales_count + 1;
  end loop;

  update public.integration_connections
  set sync_status='success',last_sync_error=null,last_synced_at=now(),
      next_sync_at=now()+interval '30 minutes',updated_at=now()
  where id=p_connection_id;
  update public.data_sources
  set status='connected',last_synced_at=now(),
      config=config||jsonb_build_object('sync_status','success','last_synced_at',now())
  where workspace_id=v_conn.workspace_id and config->>'connection_id'=p_connection_id::text;

  insert into public.integration_sync_runs(workspace_id,connection_id,provider,status,metrics_written,finished_at)
  values(v_conn.workspace_id,p_connection_id,'shopify','succeeded',v_products_count+v_sales_count,now());

  return jsonb_build_object('products_written',v_products_count,'sales_written',v_sales_count);
end;
$$;

create or replace function public.zenit_write_commerce_snapshot(p_connection_id uuid,p_products jsonb,p_sales jsonb)
returns jsonb
language sql
security definer
set search_path = ''
as $$ select private.zenit_write_commerce_snapshot(p_connection_id,p_products,p_sales); $$;

revoke all on function private.zenit_write_commerce_snapshot(uuid,jsonb,jsonb) from public,anon,authenticated;
revoke all on function public.zenit_write_commerce_snapshot(uuid,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.zenit_write_commerce_snapshot(uuid,jsonb,jsonb) to anon,authenticated;

