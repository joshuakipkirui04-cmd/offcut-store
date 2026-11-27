import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || "";
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || "";

export const isCloudConfigured = Boolean(supabaseUrl && supabaseAnonKey);
export const supabase = isCloudConfigured ? createClient(supabaseUrl, supabaseAnonKey) : null;

export const SELLER_EMAIL = (import.meta.env.VITE_SELLER_EMAIL || "joshuakipkirui04@gmail.com").toLowerCase();
export const WHATSAPP_PHONE = import.meta.env.VITE_WHATSAPP_PHONE || "254718324298";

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
