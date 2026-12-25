import Stripe from "npm:stripe@18.5.0";
import { createClient } from "npm:@supabase/supabase-js@2.49.4";

const origine = "https://vaelmyr-online.github.io";
const boutique = new URL("/boutique.html", origine);
const integration = "vaelmyr-or-v1";
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const packs = new Map([
  ["600", { or: 600, centimes: 499 }],
  ["1275", { or: 1275, centimes: 999 }],
  ["2625", { or: 2625, centimes: 1999 }],
  ["6900", { or: 6900, centimes: 4999 }],
  ["14250", { or: 14250, centimes: 9999 }],
]);

const mode = Deno.env.get("BOUTIQUE_STRIPE_MODE");
const cle = Deno.env.get("BOUTIQUE_STRIPE_KEY") ?? "";
const signature = Deno.env.get("BOUTIQUE_STRIPE_WEBHOOK_SECRET") ?? "";
const tarifs = new Map([...packs.keys()].map((pack) => [
  pack,
  Deno.env.get(`BOUTIQUE_STRIPE_PRICE_${pack}`) ?? "",
]));
const cleValide = mode === "test" && /^(sk|rk)_test_/.test(cle) ||
  mode === "live" && /^(sk|rk)_live_/.test(cle);
const configurationValide = cleValide && signature.startsWith("whsec_") &&
  [...tarifs.values()].every((tarif) => /^price_[a-zA-Z0-9]+$/.test(tarif)) &&
  new Set(tarifs.values()).size === tarifs.size;
const stripe = configurationValide
  ? new Stripe(cle, { httpClient: Stripe.createFetchHttpClient(), maxNetworkRetries: 1 })
  : null;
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

async function compteAutorise(req: Request) {
  const token = req.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return null;
  const { data: { user }, error } = await service.auth.getUser(token);
  if (error || !user) return null;
  const { data: profil, error: profilErreur } = await service.from("profiles")
    .select("role,banned_until").eq("id", user.id).maybeSingle();
  if (profilErreur) throw profilErreur;
  if (!profil || (profil.banned_until && Date.parse(profil.banned_until) > Date.now())) return null;
  if (mode === "test" && profil.role !== "admin") return null;
  return user;
}

async function personnageAutorise(personnage: string, compte: string) {
  const { data, error } = await service.from("characters").select("id")
    .eq("id", personnage).eq("account_id", compte).maybeSingle();
  if (error) throw error;
  return Boolean(data);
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
  if (evenement.livemode !== (mode === "live") ||
    !["checkout.session.completed", "checkout.session.async_payment_succeeded"].includes(evenement.type)) {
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
  if (!await personnageAutorise(personnage, compte)) {
    console.error("Personnage du paiement indisponible", paiement.id);
    return json({ erreur: "Personnage indisponible." }, 500);
  }
  const { data, error } = await service.rpc("srv_appliquer", {
    p_character: personnage,
    p_changes: { or: pack.or },
    p_raison: "achat_or_stripe",
    p_request: requete,
  });
  if (error || data?.ok !== true) {
    console.error("Crédit d’or à réessayer", paiement.id, error?.code ?? data?.erreur);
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
      return json({ mode: stripe && mode === "live" ? "live" : essai ? "test" : "ferme" });
    }
    if (req.method !== "POST") return json({ erreur: "Méthode non autorisée." }, 405);
    if (req.headers.get("origin") !== origine) return json({ erreur: "Origine non autorisée." }, 403);
    if (!stripe) return json({ erreur: "La boutique n’est pas encore ouverte." }, 503);
    return await creerPaiement(req, stripe);
  } catch (error) {
    console.error("Erreur boutique", error instanceof Error ? error.name : "requête");
    return json({ erreur: "Paiement indisponible. Réessaie dans un instant." }, 503);
  }
});
