create table private.boutique_clients (
  account_id uuid not null references auth.users (id) on delete cascade,
  test boolean not null,
  stripe_customer text not null,
  checkout_reserve_jusqua timestamptz,
  checkout_ouvert_jusqua timestamptz,
  stripe_abonnement text,
  abonnement_creation bigint,
  renouvelle boolean not null default false,
  primary key (account_id, test),
  unique (test, stripe_customer)
);

alter table private.boutique_clients enable row level security;
revoke all on private.boutique_clients from public, anon, authenticated;

create function public.boutique_client(
  p_compte uuid, p_test boolean, p_client text default null, p_reserver boolean default false
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_client private.boutique_clients%rowtype;
begin
  if p_client is not null then
    if p_client !~ '^cus_[a-zA-Z0-9]+$' then
      raise exception 'client_stripe_invalide';
    end if;
    insert into private.boutique_clients (account_id, test, stripe_customer)
    values (p_compte, p_test, p_client)
    on conflict (account_id, test) do nothing;
  end if;

  if p_reserver then
    update private.boutique_clients
      set checkout_reserve_jusqua = now() + interval '30 seconds',
          checkout_ouvert_jusqua = now() + interval '36 minutes'
      where account_id = p_compte and test = p_test
        and (checkout_reserve_jusqua is null or checkout_reserve_jusqua <= now())
      returning * into v_client;
    if not found then return jsonb_build_object('occupe', true); end if;
  else
    select * into v_client from private.boutique_clients
      where account_id = p_compte and test = p_test;
  end if;

  return jsonb_build_object('client', v_client.stripe_customer);
end;
$$;

create function public.boutique_abonnement_etat(
  p_client text, p_test boolean, p_abonnement text, p_creation bigint, p_renouvelle boolean
) returns void
language sql
security definer
set search_path = ''
as $$
  update private.boutique_clients
  set stripe_abonnement = p_abonnement,
      abonnement_creation = p_creation,
      renouvelle = p_renouvelle,
      checkout_ouvert_jusqua = null
  where stripe_customer = p_client and test = p_test
    and (abonnement_creation is null or stripe_abonnement = p_abonnement
      or (p_creation, p_abonnement) > (abonnement_creation, stripe_abonnement));
$$;

create function private.boutique_proteger_suppression() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from private.boutique_clients
    where account_id = old.id and not test and (renouvelle or checkout_ouvert_jusqua > now())
  ) then
    raise exception 'abonnement_vip_a_resilier';
  end if;
  return old;
end;
$$;

create trigger boutique_proteger_suppression
before delete on auth.users for each row execute function private.boutique_proteger_suppression();

create function public.boutique_livrer(
  p_compte uuid, p_personnage uuid, p_offre text, p_requete uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_perso public.characters%rowtype;
  v_precedent jsonb;
  v_or bigint;
  v_jours integer;
begin
  case p_offre
    when 'or-600' then v_or := 600;
    when 'or-1275' then v_or := 1275;
    when 'or-2625' then v_or := 2625;
    when 'or-6900' then v_or := 6900;
    when 'or-14250' then v_or := 14250;
    when 'vip-or-7' then v_or := -600; v_jours := 7;
    when 'vip-or-30' then v_or := -2625; v_jours := 30;
    when 'vip-or-90' then v_or := -6900; v_jours := 90;
    when 'vip-stripe-7' then v_jours := 7;
    when 'vip-stripe-30' then v_jours := 30;
    when 'vip-stripe-90' then v_jours := 90;
    else return jsonb_build_object('ok', false, 'erreur', 'offre_invalide');
  end case;

  if p_requete is null then
    return jsonb_build_object('ok', false, 'erreur', 'requete_invalide');
  end if;
  perform pg_advisory_xact_lock(hashtext('hdv:' || p_compte::text));
  v_precedent := private.debut_requete(p_requete, p_compte, 'boutique_livrer');
  if v_precedent is not null then return v_precedent; end if;

  select * into v_perso from public.characters
  where id = p_personnage and account_id = p_compte and verified for update;
  if not found or not exists (
    select 1 from private.comptes_jeu where account_id = p_compte and derniere_sync is not null
  ) then
    raise exception 'personnage_introuvable';
  end if;
  if coalesce(v_perso.gold, 0) + coalesce(v_or, 0) < 0 then
    return private.fin_requete(p_requete, jsonb_build_object('ok', false, 'erreur', 'or_insuffisant'));
  end if;

  if v_or is not null then
    perform private.bouger(
      p_compte, v_perso, 0, v_or, null, null, 0,
      case when v_or > 0 then 'achat_or_stripe' else 'achat_vip_or' end,
      'systeme', null, p_requete
    );
  end if;
  if v_jours is not null then
    insert into private.admin_dons (account_id, slot, delta)
    values (p_compte, v_perso.slot, jsonb_build_object('vip_jours', v_jours));
  end if;
  return private.fin_requete(p_requete, jsonb_build_object('ok', true));
end;
$$;

revoke all on function public.boutique_client(uuid, boolean, text, boolean) from public, anon, authenticated;
revoke all on function public.boutique_abonnement_etat(text, boolean, text, bigint, boolean) from public, anon, authenticated;
revoke all on function public.boutique_livrer(uuid, uuid, text, uuid) from public, anon, authenticated;
revoke all on function private.boutique_proteger_suppression() from public, anon, authenticated;
grant execute on function public.boutique_client(uuid, boolean, text, boolean) to service_role;
grant execute on function public.boutique_abonnement_etat(text, boolean, text, bigint, boolean) to service_role;
grant execute on function public.boutique_livrer(uuid, uuid, text, uuid) to service_role;
