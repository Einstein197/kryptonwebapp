import "server-only";
import { createServiceClient } from "../supabase/service";
import type { MarketOfferView } from "./types";

const MARKET_LISTING_SIZE = 100;

export async function getMarketOffers(userId: string): Promise<MarketOfferView[]> {
  const supabase = createServiceClient();

  const { data: offers, error } = await supabase
    .from("market_offers")
    .select("*")
    .eq("status", "open")
    .order("created_at", { ascending: false })
    .limit(MARKET_LISTING_SIZE);
  if (error) throw error;

  const offererIds = [...new Set(offers.map((offer) => offer.offerer_id))];
  const { data: users, error: usersError } = await supabase
    .from("users")
    .select("id, first_name")
    .in("id", offererIds.length > 0 ? offererIds : ["00000000-0000-0000-0000-000000000000"]);
  if (usersError) throw usersError;

  const userById = new Map(users.map((user) => [user.id, user]));
  return offers.map((offer) => ({
    id: offer.id,
    offererId: offer.offerer_id,
    offererName: userById.get(offer.offerer_id)?.first_name || "Farmer",
    isMine: offer.offerer_id === userId,
    give: { kind: offer.give_item_kind, itemId: offer.give_item_id, quality: offer.give_quality, quantity: offer.give_quantity },
    want: { kind: offer.want_item_kind, itemId: offer.want_item_id, quality: offer.want_quality, quantity: offer.want_quantity },
    createdAt: offer.created_at,
  }));
}
