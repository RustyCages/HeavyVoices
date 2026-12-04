// remove-member: admin raderar en medlems inloggningskonto (members-raden följer med via cascade).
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
  const id = String(body?.id ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "id krävs" }, 400);
  if (id === u.user.id) return json({ error: "Du kan inte ta bort ditt eget konto" }, 400);

  const { error } = await admin.auth.admin.deleteUser(id);
  if (error) return json({ error: error.message }, 400);

  return json({ success: true });
});
