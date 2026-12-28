import { CardRecord } from "@/lib/types";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { duplicateKey } from "@/lib/matching";
import { fetchAllRows } from "@/lib/pagination";
import {
  cleanupCardImages,
  removeUnreferencedCardImage,
} from "@/lib/image-cleanup";
import { IMAGE_TYPES, MAX_IMAGE_BYTES } from "@/lib/images";

import { validatePriceEvidence } from './price-evidence';

const BUCKET = "card-images";

type CardRow = {
  id: string;
  user_id: string;
  sport: string;
  player: string;
  year: string;
  brand: string;
  set_name: string;
  subset: string;
  card_number: string;
  team: string;
  rookie: boolean;
  autograph: boolean;
  relic_patch: boolean;
  serial_number: string;
  parallel: string;
  grading_company: string;
  grade: string;
  quantity: number;
  estimated_value_cad: number;
  price_evidence?: import('./price-evidence').PriceEvidence | null;
  notes: string;
  front_image_url: string;
  back_image_url: string;
  created_at: string;
  updated_at: string;
};

async function requireUser() {
  if (!isSupabaseConfigured() || !supabase)
    throw new Error("Supabase is not configured");
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.user) throw new Error("Please log in");
  // Session identifies the client request; database RLS verifies the signed JWT.
  return data.session.user;
}

export function rowToCard(row: CardRow): CardRecord {
  return {
    id: row.id,
    sport: (row.sport as any) || "Hockey",
    player: row.player || "",
    year: row.year || "",
    brand: row.brand || "",
    set: row.set_name || "",
    subset: row.subset || "",
    cardNumber: row.card_number || "",
    team: row.team || "",
    rookie: !!row.rookie,
    autograph: !!row.autograph,
    relicPatch: !!row.relic_patch,
    serialNumber: row.serial_number || "",
    parallel: row.parallel || "",
    gradingCompany: (row.grading_company as any) || "",
    grade: row.grade || "",
    quantity: Number(row.quantity || 1),
    estimatedValueCad: Number(row.estimated_value_cad || 0),
    priceEvidence: row.price_evidence || null,
    notes: row.notes || "",
    frontImage: row.front_image_url || "",
    backImage: row.back_image_url || "",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function cardToRow(card: CardRecord, userId: string) {
  return {
    id: card.id,
    user_id: userId,
    sport: card.sport,
    player: card.player,
    year: card.year,
    brand: card.brand,
    set_name: card.set,
    subset: card.subset,
    card_number: card.cardNumber,
    team: card.team,
    rookie: card.rookie,
    autograph: card.autograph,
    relic_patch: card.relicPatch,
    serial_number: card.serialNumber,
    parallel: card.parallel,
    grading_company: card.gradingCompany,
    grade: card.grade,
    quantity: card.quantity,
    estimated_value_cad: card.estimatedValueCad,
    price_evidence: validatePriceEvidence(card.priceEvidence,card.estimatedValueCad),
    notes: card.notes,
    front_image_url: card.frontImage,
    back_image_url: card.backImage,
    created_at: card.createdAt,
    updated_at: card.updatedAt,
  };
}

// Checklist imports never overwrite existing rows. Stable IDs make retries safe.
export async function insertChecklistCards(cards: CardRecord[], expectedUserId: string) {
  const user = await requireUser();
  if (user.id !== expectedUserId) throw new Error("Your account changed. Please try again.");
  if (cards.length > 100) throw new Error("Add at most 100 cards per batch.");
  const { error } = await supabase!.from("cards").upsert(
    cards.map(card => cardToRow(card, user.id)),
    { onConflict: "id", ignoreDuplicates: true },
  );
  if (error) throw error;
}

export async function saveReferencePhotos(original: CardRecord, next: CardRecord, expectedUserId: string) {
  const user = await requireUser();
  if (user.id !== expectedUserId) throw new Error("Your account changed. Please try again.");
  const { data, error } = await supabase!.from("cards").update({
    front_image_url: next.frontImage, back_image_url: next.backImage,
    notes: next.notes, updated_at: new Date().toISOString(),
  }).eq("id", original.id).eq("user_id", user.id)
    .eq("updated_at", original.updatedAt).select("id");
  if (error) throw error;
  return Boolean(data?.length);
}

async function uploadDataUrl(
  dataUrl: string,
  folder: "front" | "back",
  userId: string,
  id: string,
  uploadedPaths: string[],
) {
  if (!dataUrl || !supabase) return "";
  if (!dataUrl.startsWith("data:")) return dataUrl;

  const resp = await fetch(dataUrl);
  const blob = await resp.blob();
  if (!IMAGE_TYPES.includes(blob.type) || blob.size > MAX_IMAGE_BYTES)
    throw new Error("Use a JPEG, PNG, or WebP image smaller than 12 MB.");
  const ext =
    blob.type === "image/png"
      ? "png"
      : blob.type === "image/webp"
        ? "webp"
        : "jpg";
  const path = `${userId}/${folder}/${id}-${crypto.randomUUID()}.${ext}`;

  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, {
    contentType: blob.type,
    upsert: false,
  });
  if (error) throw error;
  uploadedPaths.push(path);

  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

export async function loadOverview(signal:AbortSignal){
  const user=await requireUser();
  signal.throwIfAborted();
  // This read-only RPC uses POST, so the SDK won't retry transient failures.
  const read = () => supabase!.rpc("vault_overview").abortSignal(signal);
  let result = await read();
  signal.throwIfAborted();
  if (result.error && [0,408,502,503,504].includes(result.status) && navigator.onLine) {
    await new Promise(resolve => setTimeout(resolve, 750 + Math.random()*500));
    signal.throwIfAborted();
    if ((await requireUser()).id !== user.id) throw Error("Account changed. Reload your vault.");
    signal.throwIfAborted();
    result = await read();
  }
  signal.throwIfAborted();
  const {data,error}=result;
  if(error)throw error;
  if(!data||!Array.isArray(data.recent)||data.recent.some((row:CardRow)=>row.user_id!==user.id)||
    ![data.total,data.entries,data.value,data.valued].every(Number.isFinite))
    throw Error("Could not verify your collection totals.");
  return {recent:(data.recent as CardRow[]).map(rowToCard),total:Number(data.total),
    entries:Number(data.entries),value:Number(data.value),valued:Number(data.valued)};
}

export async function loadCards(signal?: AbortSignal): Promise<CardRecord[]> {
  const user = await requireUser();
  const data = await fetchAllRows<CardRow>((from, to) => {
    signal?.throwIfAborted();
    const query = supabase!
      .from("cards")
      .select("*", { count: "exact" })
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, to);
    return signal ? query.abortSignal(signal) : query;
  }, row=>row.id);
  signal?.throwIfAborted();
  void cleanupCardImages(
    supabase!,
    user.id,
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
  ).catch(() => {});
  return data.map(rowToCard);
}

export async function saveCard(
  card: CardRecord,
  restore?: { expectedUserId: string; insertOnly: true },
): Promise<CardRecord> {
  if (!Number.isInteger(card.quantity) || card.quantity < 1)
    throw new Error("Quantity must be a whole number of at least 1");
  if (!Number.isFinite(card.estimatedValueCad) || card.estimatedValueCad < 0)
    throw new Error("Estimated value must be zero or more");
  const user = await requireUser();
  if (restore && restore.expectedUserId !== user.id)
    throw new Error(
      "Your account changed. Review the backup again before restoring.",
    );
  const uploadedPaths: string[] = [];
  let saved: CardRecord;
  try {
    const front = await uploadDataUrl(
      card.frontImage,
      "front",
      user.id,
      card.id,
      uploadedPaths,
    );
    const back = await uploadDataUrl(
      card.backImage,
      "back",
      user.id,
      card.id,
      uploadedPaths,
    );

    const next: CardRecord = {
      ...card,
      frontImage: front || card.frontImage,
      backImage: back || card.backImage,
      updatedAt: new Date().toISOString(),
    };

    const row = cardToRow(next, user.id);
    const query = restore?.insertOnly
      ? supabase!.from("cards").insert(row)
      : supabase!.from("cards").update(row).eq("id",card.id).eq("user_id",user.id).eq("updated_at",card.updatedAt);
    const { data, error } = restore?.insertOnly ? await query.select("*").single() : await query.select("*").maybeSingle();
    if (error) throw error;
    if (!data) throw new Error(staleCard);
    saved = rowToCard(data as any);
  } catch (error) {
    // Compensate for partial uploads when an image or the card row fails to save.
    for (const path of uploadedPaths) {
      const imageUrl = supabase!.storage.from(BUCKET).getPublicUrl(path)
        .data.publicUrl;
      // A lost response can conceal a committed save. Check references before cleanup.
      await removeUnreferencedCardImage(
        supabase!,
        user.id,
        imageUrl,
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
      ).catch(() => {});
    }
    throw error;
  }
  void cleanupCardImages(
    supabase!,
    user.id,
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
  ).catch(() => {});
  return saved;
}

export async function findDuplicate(
  card: CardRecord,
): Promise<CardRecord | null> {
  const user = await requireUser();
  const key = duplicateKey(card);
  // Narrow candidates without changing JS whitespace, accent or alias rules.
  type Candidate = Omit<CardRow,"notes"|"estimated_value_cad"|"front_image_url"|"back_image_url"|"price_evidence">;
  const rows = await fetchAllRows<Candidate>((from,to)=>{
    let query=supabase!.from("cards")
      .select("id,user_id,created_at,updated_at,sport,player,year,brand,set_name,subset,card_number,team,rookie,autograph,relic_patch,serial_number,parallel,grading_company,grade,quantity",{count:"exact"})
      .eq("user_id",user.id).eq("rookie",card.rookie).eq("autograph",card.autograph).eq("relic_patch",card.relicPatch);
    const year=card.year.trim(), number=card.cardNumber.trim();
    if(/^\d{4}(-\d{2,4})?$/.test(year))query=query.like("year","%"+year+"%");
    if(/^\d{1,10}$/.test(number))query=query.like("card_number","%"+number+"%");
    return query.order("created_at",{ascending:false}).order("id").range(from,to);
  },row=>row.id);
  for(const row of rows){
    if(row.id===card.id)continue;
    const candidate=rowToCard({...row,notes:"",estimated_value_cad:0,front_image_url:"",back_image_url:""});
    if(duplicateKey(candidate)!==key)continue;
    // Only fetch the full record for a match, and verify it is still current.
    const match=await getCard(row.id);
    if(!match||duplicateKey(match)!==key)throw Error("The matching card changed. Please try again.");
    return match;
  }
  return null;
}

export async function increaseQuantity(id: string, addQty: number) {
  await requireUser();
  if (!Number.isInteger(addQty) || addQty < 1)
    throw new Error("Quantity must be a positive whole number");
  const { data, error } = await supabase!.rpc("increment_card_quantity", {
    card_id: id,
    amount: addQty,
  });
  if (error) throw error;
  return rowToCard(data as CardRow);
}

const staleCard = "This card changed or was removed elsewhere. Nothing was overwritten. Your draft is still here.";

export async function deleteCard(id: string, updatedAt: string) {
  const user = await requireUser();
  const { data, error } = await supabase!
    .from("cards")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id).eq("updated_at",updatedAt).select("id").maybeSingle();
  if (error) throw error;
  if (!data) throw new Error(staleCard);
  await cleanupCardImages(
    supabase!,
    user.id,
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
  ).catch(() => {});
}

export async function getCard(id: string): Promise<CardRecord | null> {
  const user = await requireUser();
  const { data, error } = await supabase!
    .from("cards")
    .select("*")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) throw error;
  return data ? rowToCard(data as any) : null;
}
