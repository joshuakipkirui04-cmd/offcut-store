export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const secretKey = process.env.PAYSTACK_SECRET_KEY;
  if (!secretKey) {
    return res.status(503).json({
      configured: false,
      error: "Instant M-Pesa (Paystack) is not activated yet. Add PAYSTACK_SECRET_KEY in Vercel Environment Variables, or use Send Money (0718 324 298)."
    });
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
    const totalKES = Number(body.total);
    const phone = String(body.phone || "").trim();
    const email = String(body.email || "").trim() || (phone.replace(/[^0-9]/g, "") + "@offcut.ke");
    const location = String(body.location || "Nairobi CBD").trim();
    const delivery = String(body.delivery || "CBD Pickup (Free)").trim();
    const items = Array.isArray(body.items) ? body.items : [];

    if (!totalKES || totalKES <= 0) {
      return res.status(400).json({ error: "Invalid order total." });
    }
    if (!phone) {
      return res.status(400).json({ error: "Phone number is required." });
    }

    const reference = "OFFCUT-" + Date.now() + "-" + Math.random().toString(36).slice(2, 7).toUpperCase();
    const proto = req.headers["x-forwarded-proto"] || "https";
    const host = req.headers["x-forwarded-host"] || req.headers.host;
    const callbackUrl = proto + "://" + host + "/?paystack_ref=" + encodeURIComponent(reference);

    const psRes = await fetch("https://api.paystack.co/transaction/initialize", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + secretKey,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        email: email,
        amount: Math.round(totalKES * 100),
        currency: "KES",
        reference: reference,
        callback_url: callbackUrl,
        channels: ["mobile_money", "card"],
        metadata: {
          phone: phone,
          location: location,
          delivery: delivery,
          items: items
        }
      })
    });

    const psData = await psRes.json();
    if (!psRes.ok || !psData.status || !psData.data || !psData.data.authorization_url) {
      return res.status(400).json({
        configured: true,
        error: (psData && psData.message) || "Could not initialize Paystack checkout."
      });
    }

    return res.status(200).json({
      configured: true,
      reference: psData.data.reference || reference,
      authorization_url: psData.data.authorization_url
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Paystack server error" });
  }
}
