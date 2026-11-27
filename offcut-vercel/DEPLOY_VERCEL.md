# Offcut — Production Vercel Deployment Guide

Your production codebase is split into a fast **Vite + Compiled Tailwind CSS** frontend (with external WebP/PNG images in `public/images/`), **Supabase** (Postgres + Auth + Storage + Row-Level Security), **Safaricom Daraja M-Pesa API** routes (`api/mpesa/*`), **Resend** sale alerts, and **Vercel Web Analytics**.

## 1. Set Up Supabase (Free Tier — 3 minutes)
1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor**, paste the entire contents of `supabase/schema.sql`, and click **Run**.
   - This creates the `products` and `orders` tables, the public `garments` image bucket, and strict Row-Level Security so **only** `joshuakipkirui04@gmail.com` can upload, edit, or delete clothes and view all customer orders.
3. In **Authentication → Users**, create the seller account for `joshuakipkirui04@gmail.com` with your chosen production password.
4. Copy your **Project URL**, **anon public key**, and **service_role secret** from **Project Settings → API**.

## 2. Connect Safaricom Daraja M-Pesa API
1. Log in to [developer.safaricom.co.ke](https://developer.safaricom.co.ke) and create an app with **Lipa Na M-Pesa Online** enabled.
2. Copy your `Consumer Key`, `Consumer Secret`, `Shortcode` (Till/Paybill), and `Passkey`.
3. Set `MPESA_CALLBACK_URL` to `https://YOUR-VERCEL-DOMAIN.vercel.app/api/mpesa/callback`.
   - Start with `MPESA_ENV=sandbox` to test, then flip to `MPESA_ENV=production` once Safaricom approves your Go-Live.

## 3. Enable Instant Sale Email Alerts (Resend — Free Tier)
1. Create a free API key at [resend.com](https://resend.com).
2. Add `RESEND_API_KEY` and `SELLER_ALERT_EMAIL=joshuakipkirui04@gmail.com` in Vercel. Every confirmed M-Pesa payment automatically emails you the receipt, buyer phone, delivery location, and ordered items.

## 4. Deploy to Vercel + Turn On Visitor Analytics
1. Push this folder to GitHub and import it in [vercel.com](https://vercel.com) (Framework Preset: **Vite**).
2. Add the environment variables from `.env.example` under **Project Settings → Environment Variables**, then redeploy.
3. Open the **Analytics** tab in your Vercel project and click **Enable** — `@vercel/analytics` is already wired into `src/main.js`, so you'll immediately see real live visitors with zero lag.
