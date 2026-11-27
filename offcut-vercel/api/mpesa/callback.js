import { createClient } from "@supabase/supabase-js";

async function sendSellerSaleAlert({ receipt, phone, total, location, delivery, items }) {
  const { RESEND_API_KEY, SELLER_ALERT_EMAIL, ALERT_FROM_EMAIL = "Offcut Orders <onboarding@resend.dev>" } = process.env;
  if (!RESEND_API_KEY || !SELLER_ALERT_EMAIL) return;

  const itemLines = (items || [])
    .map((i) => `<li>${i.qty}× ${i.name} (${i.size || "M"}) — KSh ${Number(i.price * i.qty).toLocaleString("en-KE")}</li>`)
    .join("");

  await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${RESEND_API_KEY}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      from: ALERT_FROM_EMAIL,
      to: [SELLER_ALERT_EMAIL],
      subject: `New Paid M-Pesa Order: KSh ${Number(total).toLocaleString("en-KE")} (${receipt})`,
      html: `
        <div style="font-family:Inter,Arial,sans-serif;max-width:520px;margin:0 auto;padding:20px;border:1px solid #e2e8f0;border-radius:12px;">
          <h2 style="margin:0 0 8px;color:#0f172a;">New M-Pesa Sale Confirmed</h2>
          <p style="margin:0 0 16px;color:#475569;font-size:14px;">Receipt <strong>${receipt}</strong> · Paid <strong>KSh ${Number(total).toLocaleString("en-KE")}</strong></p>
          <p style="margin:0 0 6px;font-size:13px;"><strong>Buyer Phone:</strong> ${phone}</p>
          <p style="margin:0 0 12px;font-size:13px;"><strong>Delivery:</strong> ${delivery} — ${location}</p>
          <ul style="padding-left:18px;font-size:13px;color:#0f172a;">${itemLines}</ul>
        </div>
      `
    })
  });
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const callback = req.body?.Body?.stkCallback;
    if (!callback) {
      return res.status(200).json({ ResultCode: 0, ResultDesc: "Accepted" });
    }

    const checkoutId = callback.CheckoutRequestID;
    const resultCode = Number(callback.ResultCode);
    const { VITE_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;

    if (!VITE_SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
      return res.status(200).json({ ResultCode: 0, ResultDesc: "Accepted" });
    }

    const supabase = createClient(VITE_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    if (resultCode !== 0) {
      await supabase
        .from("orders")
        .update({ status: "Failed" })
        .eq("checkout_request_id", checkoutId);
      return res.status(200).json({ ResultCode: 0, ResultDesc: "Accepted" });
    }

    const meta = callback.CallbackMetadata?.Item || [];
    const getVal = (name) => meta.find((x) => x.Name === name)?.Value;
    const receipt = String(getVal("MpesaReceiptNumber") || "MPESA-CONFIRMED");

    // 1. Mark order Paid
    const { data: order } = await supabase
      .from("orders")
      .update({ status: "Paid", receipt })
      .eq("checkout_request_id", checkoutId)
      .select()
      .single();

    if (order) {
      // 2. Deduct stock for each purchased garment
      for (const item of order.items || []) {
        if (!item.productId) continue;
        const { data: prod } = await supabase
          .from("products")
          .select("stock")
          .eq("id", item.productId)
          .single();
        if (prod) {
          const nextStock = Math.max(0, Number(prod.stock || 0) - Number(item.qty || 1));
          await supabase.from("products").update({ stock: nextStock }).eq("id", item.productId);
        }
      }

      // 3. Send instant sale email alert to seller via Resend
      await sendSellerSaleAlert({
        receipt,
        phone: order.phone,
        total: order.total,
        location: order.location,
        delivery: order.delivery,
        items: order.items
      });
    }

    return res.status(200).json({ ResultCode: 0, ResultDesc: "Accepted" });
  } catch (err) {
    console.error("M-Pesa callback error:", err);
    return res.status(200).json({ ResultCode: 0, ResultDesc: "Accepted" });
  }
}
