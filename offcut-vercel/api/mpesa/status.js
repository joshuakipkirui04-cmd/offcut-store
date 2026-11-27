import { createClient } from "@supabase/supabase-js";

export default async function handler(req, res) {
  const { checkoutRequestId } = req.query || {};
  if (!checkoutRequestId) {
    return res.status(400).json({ error: "Missing checkoutRequestId" });
  }

  const { VITE_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
  if (!VITE_SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    return res.status(503).json({ error: "Supabase not configured" });
  }

  const supabase = createClient(VITE_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
  const { data, error } = await supabase
    .from("orders")
    .select("status, receipt, total, phone")
    .eq("checkout_request_id", checkoutRequestId)
    .single();

  if (error || !data) {
    return res.status(404).json({ status: "Pending" });
  }
  return res.status(200).json(data);
}
