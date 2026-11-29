export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const secretKey = process.env.PAYSTACK_SECRET_KEY;
  if (!secretKey) {
    return res.status(503).json({ verified: false, error: "PAYSTACK_SECRET_KEY is not configured." });
  }

  const reference = String((req.query && req.query.reference) || "").trim();
  if (!reference) {
    return res.status(400).json({ verified: false, error: "Missing transaction reference." });
  }

  try {
    const psRes = await fetch("https://api.paystack.co/transaction/verify/" + encodeURIComponent(reference), {
      method: "GET",
      headers: {
        Authorization: "Bearer " + secretKey
      }
    });

    const psData = await psRes.json();
    const tx = psData && psData.data;
    const isSuccess = Boolean(psRes.ok && psData.status && tx && tx.status === "success");

    if (!isSuccess) {
      return res.status(200).json({
        verified: false,
        status: (tx && tx.status) || "failed",
        message: (tx && tx.gateway_response) || (psData && psData.message) || "Payment was not completed."
      });
    }

    return res.status(200).json({
      verified: true,
      reference: tx.reference,
      amount: Math.round((tx.amount || 0) / 100),
      currency: tx.currency || "KES",
      channel: tx.channel || "mobile_money",
      paidAt: tx.paid_at || new Date().toISOString(),
      metadata: tx.metadata || {}
    });
  } catch (err) {
    return res.status(500).json({ verified: false, error: err.message || "Verification failed" });
  }
}
