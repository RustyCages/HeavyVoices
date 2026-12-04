// calendar-feed
// Prenumerationskalender (iCalendar) för telefonen. Länk: /functions/v1/calendar-feed?token=<personlig token>
// Token hämtas av medlemmen via rpc get_my_calendar_token (sidan Kalender). verify_jwt = false (kalenderappar skickar ingen inloggning).
// Innehåll: alla repetitioner/konserter/övrigt + möten medlemmen är inbjuden till. Från 30 dagar bakåt.
import { createClient } from "npm:@supabase/supabase-js@2";

const esc = (x: unknown) => String(x ?? "").replace(/[\\,;]/g, (m) => "\\" + m).replace(/\r?\n/g, "\\n");
// Rader över 75 byte ska vikas enligt RFC 5545
function fold(line: string): string {
  const enc = new TextEncoder(); if (enc.encode(line).length <= 74) return line;
  const out: string[] = []; let cur = "", len = 0;
  for (const ch of line) { const l = enc.encode(ch).length; if (len + l > (out.length ? 73 : 74)) { out.push(cur); cur = ""; len = 0; } cur += ch; len += l; }
  out.push(cur); return out.join("\r\n ");
}
const hhmm = (t: string) => t.slice(0, 2) + t.slice(3, 5) + "00";
const TZ = [
  "BEGIN:VTIMEZONE", "TZID:Europe/Stockholm",
  "BEGIN:STANDARD", "DTSTART:19701025T030000", "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU", "TZOFFSETFROM:+0200", "TZOFFSETTO:+0100", "TZNAME:CET", "END:STANDARD",
  "BEGIN:DAYLIGHT", "DTSTART:19700329T020000", "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU", "TZOFFSETFROM:+0100", "TZOFFSETTO:+0200", "TZNAME:CEST", "END:DAYLIGHT",
  "END:VTIMEZONE",
];

Deno.serve(async (req) => {
  const token = new URL(req.url).searchParams.get("token") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(token)) return new Response("Ogiltig länk", { status: 404 });
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

  const { data: tk } = await db.from("calendar_feed_tokens").select("member_id").eq("token", token).maybeSingle();
  if (!tk) return new Response("Ogiltig länk", { status: 404 });
  const { data: m } = await db.from("members").select("id, status, role, access_until").eq("id", tk.member_id).maybeSingle();
  const ok = m && ["approved", "paused"].includes(m.status) && (!m.access_until || new Date(m.access_until) > new Date() || m.role === "admin");
  if (!ok) return new Response("Ingen åtkomst", { status: 403 });

  const from = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const [{ data: evs }, { data: inv }] = await Promise.all([
    db.from("events").select("id, title, event_type, event_date, event_time, end_time, location, notes, meeting_url").gte("event_date", from).order("event_date"),
    db.from("meeting_invites").select("event_id").eq("member_id", tk.member_id),
  ]);
  const invited = new Set((inv ?? []).map((r: any) => r.event_id));
  const stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const L: string[] = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Heavy Voices//Kalender//SV", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "X-WR-CALNAME:Heavy Voices", "X-WR-TIMEZONE:Europe/Stockholm", "REFRESH-INTERVAL;VALUE=DURATION:PT1H", "X-PUBLISHED-TTL:PT1H", ...TZ];
  for (const ev of evs ?? []) {
    if (ev.event_type === "mote" && !invited.has(ev.id)) continue;
    const d = String(ev.event_date).replace(/-/g, "");
    const prefix = ({ rep: "Rep", konsert: "Konsert", mote: "Möte" } as Record<string, string>)[ev.event_type];
    L.push("BEGIN:VEVENT", `UID:hv-${ev.id}@heavyvoices.se`, `DTSTAMP:${stamp}`);
    if (ev.event_time) {
      let et = ev.end_time;
      if (!et) { const [h, mi] = String(ev.event_time).split(":").map(Number); et = String(Math.min(h + 2, 23)).padStart(2, "0") + ":" + String(mi).padStart(2, "0"); }
      L.push(`DTSTART;TZID=Europe/Stockholm:${d}T${hhmm(String(ev.event_time))}`, `DTEND;TZID=Europe/Stockholm:${d}T${hhmm(String(et))}`);
    } else {
      const next = new Date(Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8) + 1)).toISOString().slice(0, 10).replace(/-/g, "");
      L.push(`DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${next}`);
    }
    L.push(`SUMMARY:${esc((prefix ? prefix + ": " : "") + ev.title)}`);
    if (ev.location) L.push(`LOCATION:${esc(ev.location)}`);
    const desc = [ev.notes, ev.meeting_url ? "Videomöte: " + ev.meeting_url : ""].filter(Boolean).join("\n\n");
    if (desc) L.push(`DESCRIPTION:${esc(desc)}`);
    if (ev.meeting_url) L.push(`URL:${ev.meeting_url}`);
    L.push("END:VEVENT");
  }
  L.push("END:VCALENDAR");
  return new Response(L.map(fold).join("\r\n") + "\r\n", {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "private, max-age=300" },
  });
});
