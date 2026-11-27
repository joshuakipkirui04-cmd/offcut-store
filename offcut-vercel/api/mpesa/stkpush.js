import { createClient } from "@supabase/supabase-js";

function normalizePhone(raw) {
  const digits = String(raw || "").replace(/\D/g, "");
  if (/^0[71]\d{8}$/.test(digits)) return "254" + digits.slice(1);
  if (/^254[71]\d{8}$/.test(digits)) return digits;
  return null;
}

function formatTimestamp() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return (
    d.getFullYear() +
    pad(d.getMonth() + 1) +
    pad(d.getDate()) +
    pad(d.getHours()) +
    pad(d.getMinutes()) +
    pad(d.getSeconds())
  );
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const { phone, amount, items = [], location = "Nairobi CBD", delivery = "CBD Pickup (Free)", buyerEmail = "" } = req.body || {};
    const msisdn = normalizePhone(phone);
    const total = Math.round(Number(amount || 0));

    if (!msisdn) {
      return res.status(400).json({ error: "Enter a valid Safaricom M-Pesa number (07XX or 01XX)." });
    }
    if (!Number.isFinite(total) || total < 1) {
      return res.status(400).json({ error: "Invalid payment amount." });
    }

    const {
      MPESA_ENV = "sandbox",
      MPESA_CONSUMER_KEY,
      MPESA_CONSUMER_SECRET,
      MPESA_SHORTCODE,
      MPESA_PASSKEY,
      MPESA_TRANSACTION_TYPE = "CustomerPayBillOnline",
      MPESA_CALLBACK_URL,
      VITE_SUPABASE_URL,
      SUPABASE_SERVICE_ROLE_KEY
    } = process.env;

    if (!MPESA_CONSUMER_KEY || !MPESA_CONSUMER_SECRET || !MPESA_SHORTCODE || !MPESA_PASSKEY || !MPESA_CALLBACK_URL) {
      return res.status(503).json({
        error: "M-Pesa Daraja environment variables are not configured yet.",
        demoFallback: true
      });
    }

    const baseUrl =
      MPESA_ENV === "production"
        ? "https://api.safaricom.co.ke"
        : "https://sandbox.safaricom.co.ke";

    // 1. Obtain Safaricom OAuth access token
    const basicAuth = Buffer.from(`${MPESA_CONSUMER_KEY}:${MPESA_CONSUMER_SECRET}`).toString("base64");
    const tokenRes = await fetch(`${baseUrl}/oauth/v1/generate?grant_type=client_credentials`, {
      headers: { Authorization: `Basic ${basicAuth}` }
    });
    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.access_token) {
      return res.status(502).json({ error: "Failed to authenticate with Safaricom Daraja." });
    }

    // 2. Send STK Push request
    const timestamp = formatTimestamp();
    const password = Buffer.from(`${MPESA_SHORTCODE}${MPESA_PASSKEY}${timestamp}`).toString("base64");

    const stkPayload = {
      BusinessShortCode: MPESA_SHORTCODE,
      Password: password,
      Timestamp: timestamp,
      TransactionType: MPESA_TRANSACTION_TYPE,
      Amount: total,
      PartyA: msisdn,
      PartyB: MPESA_SHORTCODE,
      PhoneNumber: msisdn,
      CallBackURL: MPESA_CALLBACK_URL,
      AccountReference: "OFFCUT",
      TransactionDesc: "Offcut Order Payment"
    };

    const stkRes = await fetch(`${baseUrl}/mpesa/stkpush/v1/processrequest`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(stkPayload)
    });
    const stkData = await stkRes.json();

    if (!stkRes.ok || stkData.ResponseCode !== "0") {
      return res.status(400).json({
        error: stkData.errorMessage || stkData.ResponseDescription || "M-Pesa prompt could not be sent."
      });
    }

    // 3. Record Pending order in Supabase so callback can match CheckoutRequestID
    if (VITE_SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY) {
      const supabase = createClient(VITE_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
      await supabase.from("orders").insert({
        checkout_request_id: stkData.CheckoutRequestID,
        buyer_email: buyerEmail,
        phone: msisdn,
        location,
        delivery,
        items,
        total,
        status: "Pending"
      });
    }

    return res.status(200).json({
      ok: true,
      checkoutRequestId: stkData.CheckoutRequestID,
      customerMessage: stkData.CustomerMessage || "M-Pesa prompt sent to your phone."
    });
  } catch (err) {
    console.error("STK Push error:", err);
    return res.status(500).json({ error: "Server error initiating M-Pesa STK Push." });
  }
}
