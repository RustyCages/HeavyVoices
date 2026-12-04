// invite-member: admin bjuder in en ny medlem (mejl) eller skapar kontot direkt med lösenord.
// Servern kollar att anroparen är inloggad, har role = 'admin' OCH status = 'approved'.
// Använder npm:@supabase/supabase-js@2 (inte jsr:@supabase/server, se lärdomen i säkerhetsgranskningen).
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "Inte inloggad" }, 401);
  const { data: u, error: uErr } = await admin.auth.getUser(token);
  if (uErr || !u?.user) return json({ error: "Ogiltig inloggning" }, 401);

  const { data: caller } = await admin.from("members").select("role, status").eq("id", u.user.id).maybeSingle();
  if (!caller || caller.role !== "admin" || caller.status !== "approved") {
    return json({ error: "Kräver admin-behörighet" }, 403);
  }

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Ogiltig JSON" }, 400); }
  const name = String(body?.name ?? "").trim();
  const email = String(body?.email ?? "").trim().toLowerCase();
  const role = body?.role === "admin" ? "admin" : "medlem";
  const password = body?.password ? String(body.password) : "";
  if (!email || !name) return json({ error: "E-post och namn krävs" }, 400);
  if (name.length > 100 || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return json({ error: "Ogiltigt namn eller e-post" }, 400);
  }

  let userId: string;
  if (password) {
    if (password.length < 10) return json({ error: "Lösenordet måste vara minst 10 tecken" }, 400);
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (error) return json({ error: error.message }, 400);
    userId = data.user.id;
  } else {
    const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
      redirectTo: "https://heavyvoices.se/satt-losenord.html",
    });
    if (error) return json({ error: error.message }, 400);
    userId = data.user.id;
  }

  const { error: insertError } = await admin.from("members").insert({ id: userId, name, email, role });
  if (insertError) return json({ error: insertError.message }, 400);

  return json({ success: true });
});
