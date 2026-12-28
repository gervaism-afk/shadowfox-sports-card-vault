import type { SupabaseClient } from "@supabase/supabase-js";
import { imageObjectPath } from "./images";

export async function removeUnreferencedCardImage(client: SupabaseClient, userId: string, imageUrl: string, projectUrl: string) {
  const path = imageObjectPath(imageUrl, userId, projectUrl);
  if (!path) return true;
  const references = await Promise.all([
    client.from("cards").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("front_image_url", imageUrl),
    client.from("cards").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("back_image_url", imageUrl),
  ]);
  if (references.some((result) => result.error || result.count === null || result.count > 0)) return false;
  const { error } = await client.storage.from("card-images").remove([path]);
  return !error;
}

// Reconnects and restores can schedule one queue scan per card. Only reuse
// successful empty scans. Never share queue state across clients or owners.
type Scan = { running?: Promise<void>; emptyUntil: number };
const scans = new WeakMap<SupabaseClient,Map<string,Scan>>();

export async function cleanupCardImages(client: SupabaseClient, userId: string, projectUrl: string) {
  let owners=scans.get(client);
  if(!owners){ owners=new Map(); scans.set(client,owners); }
  const key=JSON.stringify([projectUrl,userId]);
  const scan=owners.get(key)??{emptyUntil:0};
  if(scan.running)return scan.running;
  if(scan.emptyUntil>Date.now())return;
  owners.set(key,scan);
  scan.running=drainQueue(client,userId,projectUrl,scan);
  try { await scan.running; }
  finally {
    scan.running=undefined;
    if(scan.emptyUntil<=Date.now())owners.delete(key);
  }
}

async function drainQueue(client: SupabaseClient, userId: string, projectUrl: string, scan: Scan) {
  const { data: queue, error } = await client.from("card_image_cleanup").select("id,image_url")
    .eq("user_id", userId).order("created_at").order("id").limit(100);
  if (error) return; // Missing migration or failed network: keep the saved card intact.
  if(queue?.length===0)scan.emptyUntil=Date.now()+60000;
  for (const job of queue || []) {
    if (!await removeUnreferencedCardImage(client, userId, job.image_url, projectUrl)) continue;
    await client.from("card_image_cleanup").delete().eq("id", job.id).eq("user_id", userId);
  }
}
