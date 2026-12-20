// tts – programledarröst för Party Mode med Microsoft Azure Speech (svenska neurala röster).
// Varje text läses in EN gång: ljudet sparas i Storage (heavy-voices-stems/party/tts/<hash>.mp3) och återanvänds.
//
// Body:    { text, voice?, lang? }   voice: 'sofie' | 'mattias' | 'hillevi' (standard sofie), lang: 'sv' | 'en'
//          { texts: [..], voice? }  förhämta flera (max 20) – svarar med en url per text
// Svar:    { url } eller { urls: [] }   (signerad länk, 6 h)    { error, code: 'no_key' | ... } vid fel
// Secrets: AZURE_SPEECH_KEY, AZURE_SPEECH_REGION (t.ex. swedencentral)
// Behörighet: admin/stämledare alltid, medlemmar när party_settings.members_enabled = true.
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const VOICES: Record<string, string> = {
  sofie: "sv-SE-SofieNeural",
  mattias: "sv-SE-MattiasNeural",
  hillevi: "sv-SE-HilleviNeural",
};
// engelska frågor (ej översatta) läses med en brittisk röst av samma kön
const EN_VOICES: Record<string, string> = {
  sofie: "en-GB-SoniaNeural",
  mattias: "en-GB-RyanNeural",
  hillevi: "en-GB-LibbyNeural",
};
const BUCKET = "heavy-voices-stems";
const xesc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

async function sha(s: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "Inte inloggad" }, 401);
  const { data: u, error: uErr } = await admin.auth.getUser(token);
  if (uErr || !u?.user) return json({ error: "Ogiltig inloggning" }, 401);
  const { data: me } = await admin.from("members").select("role, status, stamledare").eq("id", u.user.id).single();
  if (!me || me.status !== "approved") return json({ error: "Inte godkänd medlem" }, 403);
  if (me.role !== "admin" && !me.stamledare) {
    const { data: s } = await admin.from("party_settings").select("members_enabled").eq("id", 1).maybeSingle();
    if (!s?.members_enabled) return json({ error: "Party Mode är inte öppnat för medlemmar" }, 403);
  }

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Ogiltig JSON" }, 400); }
  const vkey = String(body?.voice || "sofie").toLowerCase();
  const en = body?.lang === "en";
  const voice = (en ? EN_VOICES : VOICES)[vkey] || (en ? EN_VOICES.sofie : VOICES.sofie);
  const xmlLang = en ? "en-GB" : "sv-SE";
  const list: string[] = (Array.isArray(body?.texts) ? body.texts : [body?.text])
    .slice(0, 20).map((t: unknown) => String(t ?? "").replace(/\s+/g, " ").trim().slice(0, 700));
  if (!list.some(Boolean)) return json({ error: "text saknas" }, 400);

  const key = Deno.env.get("AZURE_SPEECH_KEY"), region = Deno.env.get("AZURE_SPEECH_REGION");

  async function one(text: string): Promise<string | null> {
    if (!text) return null;
    const path = `party/tts/${(await sha(voice + "|" + text)).slice(0, 40)}.mp3`;
    // redan inläst?
    const { data: ex } = await admin.storage.from(BUCKET).createSignedUrl(path, 3600 * 6);
    if (ex?.signedUrl) return ex.signedUrl;          // createSignedUrl ger fel om filen inte finns
    if (!key || !region) throw Object.assign(new Error("Azure-nyckeln saknas"), { code: "no_key" });
    const ssml = `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${xmlLang}"><voice name="${voice}"><prosody rate="+4%">${xesc(text)}</prosody></voice></speak>`;
    const r = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
      method: "POST",
      headers: {
        "Ocp-Apim-Subscription-Key": key,
        "Content-Type": "application/ssml+xml",
        "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3",
        "User-Agent": "heavyvoices-party",
      },
      body: ssml,
    });
    if (!r.ok) {
      const code = r.status === 401 || r.status === 403 ? "bad_key" : r.status === 429 ? "quota" : "azure_error";
      throw Object.assign(new Error(code === "bad_key" ? "Azure-nyckeln eller regionen stämmer inte" : code === "quota" ? "Azure-kvoten är slut för stunden" : `Azure svarade ${r.status}`), { code });
    }
    const audio = new Uint8Array(await r.arrayBuffer());
    const { error: upErr } = await admin.storage.from(BUCKET).upload(path, audio, { contentType: "audio/mpeg", upsert: true });
    if (upErr) throw new Error("Kunde inte spara ljudet: " + upErr.message);
    const { data: sig } = await admin.storage.from(BUCKET).createSignedUrl(path, 3600 * 6);
    return sig?.signedUrl ?? null;
  }

  try {
    const urls: (string | null)[] = [];
    for (const t of list) urls.push(await one(t));      // i tur och ordning – Azure gratisnivå tål få samtidiga anrop
    return Array.isArray(body?.texts) ? json({ urls }) : json({ url: urls[0] });
  } catch (e: any) {
    return json({ error: e.message, code: e.code || "error" });
  }
});
