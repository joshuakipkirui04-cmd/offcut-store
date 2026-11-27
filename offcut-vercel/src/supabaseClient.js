import { createClient } from "@supabase/supabase-js";

const rawUrl = String(import.meta.env.VITE_SUPABASE_URL || "")
  .trim()
  .replace(/^[\["'`]+|[\]"'`]+$/g, "")
  .trim();
const supabaseUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : "";
const supabaseAnonKey = String(import.meta.env.VITE_SUPABASE_ANON_KEY || "").trim();

let client = null;
if (supabaseUrl && supabaseAnonKey) {
  try {
    client = createClient(supabaseUrl, supabaseAnonKey);
  } catch (err) {
    console.warn("Supabase client init failed; running in local mode:", err);
    client = null;
  }
}

export const isCloudConfigured = Boolean(client);
export const supabase = client;

export const SELLER_EMAIL = (import.meta.env.VITE_SELLER_EMAIL || "joshuakipkirui04@gmail.com").trim().toLowerCase();
export const WHATSAPP_PHONE = String(import.meta.env.VITE_WHATSAPP_PHONE || "254718324298").replace(/\D/g, "");

export async function uploadGarmentBlob(dataUrl, prefix = "garment") {
  if (!supabase) return dataUrl;
  const blob = await (await fetch(dataUrl)).blob();
  const ext = blob.type.includes("png") ? "png" : "jpg";
  const path = `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
  const { error } = await supabase.storage.from("garments").upload(path, blob, {
    contentType: blob.type || "image/jpeg",
    cacheControl: "31536000",
    upsert: false
  });
  if (error) throw error;
  const { data } = supabase.storage.from("garments").getPublicUrl(path);
  return data.publicUrl;
}
