import { NextResponse } from "next/server";
import connect from "./connect";
import { getOptOutSecret, verifyOptOutToken } from "./optout";

export async function handleUnsubscribeRequest(
  req,
  { connectFn = connect, env = process.env, isOneClickPost = false } = {},
) {
  const secret = getOptOutSecret(env);
  if (!secret) {
    return NextResponse.json(
      { ok: false, error: "Unsubscribe service is not configured." },
      { status: 503 },
    );
  }

  let token = "";
  try {
    token = new URL(req.url).searchParams.get("token") || "";
  } catch {
    token = "";
  }

  const verified = verifyOptOutToken(token, secret);
  if (!verified?.email) {
    if (!isOneClickPost) {
      return new NextResponse(
        `<!doctype html><html lang="en"><head><meta charset="utf-8"/><title>Invalid Opt-Out Link — MBMB</title></head><body style="font-family:Arial,sans-serif;max-width:520px;margin:48px auto;padding:24px;color:#0f172a;"><h1>Invalid or Expired Link</h1><p>This unsubscribe link could not be verified. You may reply STOP to any message from Medical Billing Miami Beach to opt out.</p></body></html>`,
        {
          status: 400,
          headers: { "Content-Type": "text/html; charset=utf-8" },
        },
      );
    }
    return NextResponse.json(
      { ok: false, error: "Invalid or missing opt-out token." },
      { status: 400 },
    );
  }

  if (!env.MONGODB_URI || !env.SEK) {
    return NextResponse.json(
      { ok: false, error: "Suppression store is not configured." },
      { status: 503 },
    );
  }

  try {
    const client = await connectFn();
    const db = client.db(env.MBMB || "mbmb");
    const nowIso = new Date().toISOString();
    const email = verified.email;

    await db.collection("mbmb_suppressions").updateOne(
      { email },
      {
        $set: {
          email,
          reason: isOneClickPost ? "https_one_click_opt_out" : "https_opt_out",
          updatedAt: nowIso,
        },
        $setOnInsert: { createdAt: nowIso },
      },
      { upsert: true },
    );

    await db.collection("mbmb_leads").updateMany(
      { email },
      {
        $set: {
          unsubscribed: true,
          unsubscribedAt: nowIso,
        },
      },
    );

    if (!isOneClickPost) {
      return new NextResponse(
        `<!doctype html><html lang="en"><head><meta charset="utf-8"/><title>Unsubscribed — Medical Billing Miami Beach</title></head><body style="font-family:Arial,sans-serif;max-width:520px;margin:48px auto;padding:24px;color:#0f172a;"><h1>You Are Unsubscribed</h1><p>Your address has been added to our permanent suppression list and will not receive automated follow-up emails from Medical Billing Miami Beach.</p></body></html>`,
        {
          status: 200,
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": "no-store",
          },
        },
      );
    }

    return NextResponse.json(
      { ok: true, unsubscribed: true },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    console.error("Unsubscribe API persistence error");
    return NextResponse.json(
      { ok: false, error: "Unable to record opt-out request." },
      { status: 500 },
    );
  }
}
