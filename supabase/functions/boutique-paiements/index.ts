import Stripe from "npm:stripe@18.5.0";
import { createClient } from "npm:@supabase/supabase-js@2.49.4";

const origine = "https://vaelmyr-online.github.io";
const boutique = new URL("/boutique.html", origine);
const integration = "vaelmyr-or-v1";
const integrationVip = "vaelmyr-vip-v1";
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const packs = new Map([
  ["600", { or: 600, centimes: 499 }],
  ["1275", { or: 1275, centimes: 999 }],
  ["2625", { or: 2625, centimes: 1999 }],
  ["6900", { or: 6900, centimes: 4999 }],
  ["14250", { or: 14250, centimes: 9999 }],
]);
const vip = new Map([
  ["7", { centimes: 499, interval: "week", nombre: 1 }],
  ["30", { centimes: 1999, interval: "day", nombre: 30 }],
  ["90", { centimes: 4999, interval: "day", nombre: 90 }],
]);

const mode = Deno.env.get("BOUTIQUE_STRIPE_MODE");
const cle = Deno.env.get("BOUTIQUE_STRIPE_KEY") ?? "";
const signature = Deno.env.get("BOUTIQUE_STRIPE_WEBHOOK_SECRET") ?? "";
const tarifs = new Map([...packs.keys()].map((pack) => [
  pack,
  Deno.env.get(`BOUTIQUE_STRIPE_PRICE_${pack}`) ?? "",
]));
const tarifsVip = new Map([...vip.keys()].map((jours) => [
  jours,
  Deno.env.get(`BOUTIQUE_STRIPE_VIP_${jours}`) ?? "",
]));
const cleValide = mode === "test" && /^(sk|rk)_test_/.test(cle) ||
  mode === "live" && /^(sk|rk)_live_/.test(cle);
const configurationValide = cleValide && signature.startsWith("whsec_") &&
  [...tarifs.values()].every((tarif) => /^price_[a-zA-Z0-9]+$/.test(tarif)) &&
  new Set(tarifs.values()).size === tarifs.size;
const stripe = configurationValide
  ? new Stripe(cle, { httpClient: Stripe.createFetchHttpClient(), maxNetworkRetries: 1, timeout: 10000 })
  : null;
const vipStripeDisponible = [...tarifsVip.values()].every((tarif) => /^price_[a-zA-Z0-9]+$/.test(tarif)) &&
  new Set(tarifsVip.values()).size === tarifsVip.size &&
  (mode === "test" || Deno.env.get("BOUTIQUE_STRIPE_VIP_LIVE") === "on");
const vipOrDisponible = Deno.env.get("BOUTIQUE_VIP_OR") === "on";
const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const service = createClient(supabaseUrl, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const titresCors = {
  "Access-Control-Allow-Origin": origine,
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Cache-Control": "no-store",
};

function json(donnees: object, status = 200) {
  return Response.json(donnees, { status, headers: titresCors });
}

async function compteAutorise(req: Request, modeStripe = true) {
  const token = req.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return null;
  const { data: { user }, error } = await service.auth.getUser(token);
  if (error || !user) return null;
  const { data: profil, error: profilErreur } = await service.from("profiles")
    .select("role,banned_until").eq("id", user.id).maybeSingle();
  if (profilErreur) throw profilErreur;
  if (!profil || (profil.banned_until && Date.parse(profil.banned_until) > Date.now())) return null;
  if (modeStripe && mode === "test" && profil.role !== "admin") return null;
  return user;
}

async function personnageAutorise(personnage: string, compte: string) {
  const { data, error } = await service.from("characters").select("id")
    .eq("id", personnage).eq("account_id", compte).eq("verified", true).maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

async function livrer(compte: string, personnage: string, offre: string, requete: string) {
  const { data, error } = await service.rpc("boutique_livrer", {
    p_compte: compte, p_personnage: personnage, p_offre: offre, p_requete: requete,
  });
  if (error) throw error;
  return data;
}

async function acheterVipOr(req: Request) {
  const joueur = await compteAutorise(req, false);
  if (!joueur) return json({ erreur: "Connexion requise." }, 403);
  const corps = await req.json().catch(() => null);
  if (!vip.has(corps?.jours) || !uuid.test(corps?.personnage ?? "") || !uuid.test(corps?.requete ?? "")) {
    return json({ erreur: "Choisis une durée et un personnage." }, 400);
  }
  const requete = await identifiantLivraison(`vip-or:${joueur.id}:${corps.requete}`);
  const resultat = await livrer(joueur.id, corps.personnage, `vip-or-${corps.jours}`, requete);
  return resultat?.ok === true
    ? json({ ok: true })
    : json({ erreur: resultat?.erreur === "or_insuffisant" ? "Ce personnage n’a pas assez d’or." : "Achat VIP indisponible." }, 409);
}

async function clientVip(compte: string, nouveau?: string, reserver = false) {
  const { data, error } = await service.rpc("boutique_client", {
    p_compte: compte, p_test: mode === "test", p_client: nouveau ?? null, p_reserver: reserver,
  });
  if (error) throw error;
  return data as { client?: string; occupe?: boolean };
}

async function portailVip(client: Stripe, id: string) {
  const portail = await client.billingPortal.sessions.create({ customer: id, return_url: `${boutique.href}#vip` });
  return json({ url: portail.url });
}

async function ouvrirVip(req: Request, client: Stripe, gestion: boolean) {
  const joueur = await compteAutorise(req);
  if (!joueur) return json({ erreur: "Connexion ou accès à la boutique requis." }, 403);
  let { client: id } = await clientVip(joueur.id);
  if (gestion) return id
    ? portailVip(client, id)
    : json({ erreur: "Aucun abonnement à gérer sur ce compte." }, 404);
  if (!vipStripeDisponible) return json({ erreur: "Abonnements VIP indisponibles." }, 503);
  const corps = await req.json().catch(() => null);
  const offre = typeof corps?.jours === "string" ? vip.get(corps.jours) : undefined;
  const personnage = typeof corps?.personnage === "string" ? corps.personnage : "";
  if (!offre || !uuid.test(personnage)) return json({ erreur: "Choisis une durée et un personnage." }, 400);
  if (!await personnageAutorise(personnage, joueur.id)) return json({ erreur: "Personnage indisponible." }, 403);

  if (!id) {
    const nouveau = await client.customers.create(
      { metadata: { integration: integrationVip, compte: joueur.id } },
      { idempotencyKey: `vaelmyr-vip-client-${joueur.id}` },
    );
    id = (await clientVip(joueur.id, nouveau.id)).client;
  }
  if (!id) throw new Error("Client Stripe indisponible");
  if ((await clientVip(joueur.id, undefined, true)).occupe) {
    return json({ erreur: "Une demande est déjà en cours. Réessaie dans quelques instants." }, 409);
  }
  const abonnements = await client.subscriptions.list({ customer: id, status: "all", limit: 100 });
  if (abonnements.has_more || abonnements.data.some((abo) => !["canceled", "incomplete_expired"].includes(abo.status))) {
    return portailVip(client, id);
  }
  const sessions = await client.checkout.sessions.list({ customer: id, status: "open", limit: 10 });
  const ouverte = sessions.data.find((session) => session.mode === "subscription");
  if (ouverte?.url) {
    if (ouverte.metadata?.jours === corps.jours && ouverte.metadata?.personnage === personnage) return json({ url: ouverte.url });
    return json({ erreur: "Une autre formule VIP est déjà en attente dans Stripe." }, 409);
  }
  const tarif = await client.prices.retrieve(tarifsVip.get(corps.jours)!);
  if (!tarif.active || tarif.type !== "recurring" || tarif.livemode !== (mode === "live") ||
    tarif.unit_amount !== offre.centimes || tarif.currency !== "eur" || tarif.tax_behavior !== "inclusive" ||
    tarif.recurring?.interval !== offre.interval || tarif.recurring?.interval_count !== offre.nombre) {
    return json({ erreur: "Cette formule VIP est momentanément indisponible." }, 503);
  }
  const metadata = { integration: integrationVip, compte: joueur.id, personnage, jours: corps.jours, tarif: tarif.id };
  const paiement = await client.checkout.sessions.create({
    mode: "subscription",
    customer: id,
    locale: "fr",
    payment_method_types: ["card"],
    line_items: [{ price: tarif.id, quantity: 1 }],
    client_reference_id: joueur.id,
    success_url: `${boutique.href}?paiement=${mode === "test" ? "retour-vip-test&test=1" : "retour-vip"}#vip`,
    cancel_url: `${boutique.href}?paiement=annule#vip`,
    expires_at: Math.floor(Date.now() / 1000) + 35 * 60,
    subscription_data: { metadata },
    metadata,
    automatic_tax: { enabled: Deno.env.get("BOUTIQUE_STRIPE_AUTOMATIC_TAX") === "on" },
  });
  if (!paiement.url) throw new Error("URL de l’abonnement manquante");
  return json({ url: paiement.url });
}

async function identifiantLivraison(id: string) {
  const empreinte = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`vaelmyr-boutique:${id}`)));
  empreinte[6] = (empreinte[6] & 15) | 128;
  empreinte[8] = (empreinte[8] & 63) | 128;
  const hex = [...empreinte.slice(0, 16)].map((octet) => octet.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

async function enregistrerEtat(abonnement: Stripe.Subscription) {
  if (abonnement.metadata.integration !== integrationVip) return;
  const id = typeof abonnement.customer === "string" ? abonnement.customer : abonnement.customer.id;
  const renouvelle = !["canceled", "incomplete_expired"].includes(abonnement.status) &&
    !abonnement.cancel_at_period_end && !abonnement.cancel_at;
  const { error } = await service.rpc("boutique_abonnement_etat", {
    p_client: id, p_test: mode === "test", p_abonnement: abonnement.id,
    p_creation: abonnement.created, p_renouvelle: renouvelle,
  });
  if (error) throw error;
}

async function livrerFacture(client: Stripe, entree: Stripe.Invoice) {
  const factureId = entree.id;
  if (!factureId) return json({ erreur: "Identifiant de facture manquant." }, 400);
  const facture = await client.invoices.retrieve(factureId);
  const abonnementRef = facture.parent?.subscription_details?.subscription;
  if (!abonnementRef) return json({ recu: true });
  const abonnement = await client.subscriptions.retrieve(typeof abonnementRef === "string" ? abonnementRef : abonnementRef.id);
  const meta = abonnement.metadata;
  if (meta.integration !== integrationVip) return json({ recu: true });
  await enregistrerEtat(abonnement);
  const offre = vip.get(meta.jours);
  const stripeClient = typeof facture.customer === "string" ? facture.customer : facture.customer?.id;
  const ligne = facture.lines.data[0];
  if (!offre || !uuid.test(meta.compte ?? "") || !uuid.test(meta.personnage ?? "") ||
    !stripeClient || (await clientVip(meta.compte)).client !== stripeClient ||
    facture.status !== "paid" || facture.livemode !== (mode === "live") || facture.currency !== "eur" ||
    facture.amount_paid !== offre.centimes || !["subscription_create", "subscription_cycle"].includes(facture.billing_reason ?? "") ||
    facture.lines.has_more || facture.lines.data.length !== 1 || ligne.quantity !== 1 ||
    ligne.pricing?.price_details?.price !== meta.tarif) {
    console.error("Facture VIP à vérifier", facture.id);
    return json({ erreur: "Facture VIP incompatible avec le catalogue." }, 500);
  }
  if (mode === "test") return json({ recu: true, test: true });
  const resultat = await livrer(meta.compte, meta.personnage, `vip-stripe-${meta.jours}`, await identifiantLivraison(`facture:${factureId}`));
  if (resultat?.ok !== true) throw new Error("Livraison VIP à réessayer");
  return json({ recu: true });
}

async function creerPaiement(req: Request, client: Stripe) {
  const joueur = await compteAutorise(req);
  if (!joueur) return json({ erreur: "Connexion ou accès à la boutique requis." }, 403);
  const corps = await req.json().catch(() => null);
  const pack = typeof corps?.pack === "string" ? packs.get(corps.pack) : undefined;
  const personnage = typeof corps?.personnage === "string" ? corps.personnage : "";
  if (!pack || !uuid.test(personnage)) return json({ erreur: "Choisis un pack et un personnage." }, 400);
  if (!await personnageAutorise(personnage, joueur.id)) {
    return json({ erreur: "Ce personnage n’appartient pas à ton compte." }, 403);
  }

  const tarif = await client.prices.retrieve(tarifs.get(corps.pack)!);
  if (!tarif.active || tarif.type !== "one_time" || tarif.livemode !== (mode === "live") ||
    tarif.unit_amount !== pack.centimes || tarif.currency !== "eur" || tarif.tax_behavior !== "inclusive") {
    console.error("Tarif Stripe incompatible avec le catalogue", tarif.id);
    return json({ erreur: "Ce pack est momentanément indisponible." }, 503);
  }

  const paiement = await client.checkout.sessions.create({
    mode: "payment",
    locale: "fr",
    payment_method_types: ["card"],
    line_items: [{ price: tarif.id, quantity: 1 }],
    client_reference_id: joueur.id,
    success_url: `${boutique.href}?paiement=${mode === "test" ? "retour-test&test=1" : "retour"}`,
    cancel_url: `${boutique.href}?paiement=annule`,
    metadata: { integration, personnage, pack: corps.pack, tarif: tarif.id, requete: crypto.randomUUID() },
    automatic_tax: { enabled: Deno.env.get("BOUTIQUE_STRIPE_AUTOMATIC_TAX") === "on" },
  });
  if (!paiement.url) throw new Error("URL de Checkout manquante");
  return json({ url: paiement.url });
}

async function recevoirPaiement(req: Request, client: Stripe) {
  const entete = req.headers.get("stripe-signature");
  if (!entete) return json({ erreur: "Signature requise." }, 400);
  let evenement: Stripe.Event;
  try {
    evenement = await client.webhooks.constructEventAsync(
      await req.text(), entete, signature, undefined, Stripe.createSubtleCryptoProvider(),
    );
  } catch {
    return json({ erreur: "Signature invalide." }, 400);
  }
  if (evenement.livemode !== (mode === "live")) {
    return json({ recu: true });
  }
  if (evenement.type === "invoice.paid") return livrerFacture(client, evenement.data.object);
  if (evenement.type === "customer.subscription.created" || evenement.type === "customer.subscription.updated" ||
    evenement.type === "customer.subscription.deleted") {
    const abonnement = evenement.data.object;
    if (abonnement.metadata.integration === integrationVip) {
      await enregistrerEtat(await client.subscriptions.retrieve(abonnement.id));
    }
    return json({ recu: true });
  }
  if (!["checkout.session.completed", "checkout.session.async_payment_succeeded"].includes(evenement.type)) {
    return json({ recu: true });
  }
  const recu = evenement.data.object as Stripe.Checkout.Session;
  if (recu.metadata?.integration !== integration) return json({ recu: true });
  const paiement = await client.checkout.sessions.retrieve(recu.id, { expand: ["line_items"] });
  if (paiement.payment_status !== "paid") return json({ recu: true });

  const meta = paiement.metadata;
  const pack = packs.get(meta?.pack ?? "");
  const compte = paiement.client_reference_id ?? "";
  const personnage = meta?.personnage ?? "";
  const requete = meta?.requete ?? "";
  const lignes = paiement.line_items;
  if (!pack || meta?.integration !== integration || paiement.mode !== "payment" ||
    paiement.livemode !== evenement.livemode || paiement.currency !== "eur" ||
    paiement.amount_total !== pack.centimes || !uuid.test(compte) ||
    !uuid.test(personnage) || !uuid.test(requete) || lignes?.has_more ||
    lignes?.data.length !== 1 || lignes.data[0].quantity !== 1 ||
    !meta.tarif || lignes.data[0].price?.id !== meta.tarif) {
    console.error("Paiement boutique à vérifier", paiement.id);
    return json({ erreur: "Paiement incompatible avec le catalogue." }, 500);
  }
  if (mode === "test") return json({ recu: true, test: true });
  const resultat = await livrer(compte, personnage, `or-${pack.or}`, requete);
  if (resultat?.ok !== true) {
    console.error("Crédit d’or à réessayer", paiement.id, resultat?.erreur);
    return json({ erreur: "Crédit en attente." }, 500);
  }
  return json({ recu: true });
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: titresCors });
  try {
    if (url.pathname.endsWith("/webhook")) {
      if (req.method !== "POST") return json({ erreur: "Méthode non autorisée." }, 405);
      return stripe ? await recevoirPaiement(req, stripe) : json({ erreur: "Boutique fermée." }, 503);
    }
    if (req.method === "GET") {
      const essai = stripe && mode === "test" && url.searchParams.get("test") === "1" &&
        await compteAutorise(req);
      const disponible = stripe && mode === "live" || essai;
      return json({ mode: disponible ? mode : "ferme", vip: Boolean(disponible && vipStripeDisponible), vipOr: vipOrDisponible });
    }
    if (req.method !== "POST") return json({ erreur: "Méthode non autorisée." }, 405);
    if (req.headers.get("origin") !== origine) return json({ erreur: "Origine non autorisée." }, 403);
    if (url.pathname.endsWith("/vip-or")) return vipOrDisponible
      ? await acheterVipOr(req)
      : json({ erreur: "Achat de VIP en or indisponible." }, 503);
    if (!stripe) return json({ erreur: "La boutique n’est pas encore ouverte." }, 503);
    if (url.pathname.endsWith("/vip")) return await ouvrirVip(req, stripe, false);
    if (url.pathname.endsWith("/portail")) return await ouvrirVip(req, stripe, true);
    return await creerPaiement(req, stripe);
  } catch (error) {
    console.error("Erreur boutique", error instanceof Error ? error.name : "requête");
    return json({ erreur: "Paiement indisponible. Réessaie dans un instant." }, 503);
  }
});
