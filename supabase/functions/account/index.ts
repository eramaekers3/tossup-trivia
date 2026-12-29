/* Creates and deletes Tossup accounts. Supabase Auth hashes and stores the passwords.
   Players have a username, not an email, so each account gets a made-up address that never receives mail. */
import { createClient } from 'npm:@supabase/supabase-js@2.57.4';
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info', 'access-control-allow-methods': 'POST, OPTIONS' };
const say = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json' } });
const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const db = createClient(Deno.env.get('SUPABASE_URL')!, key, { auth: { persistSession: false, autoRefreshToken: false } });
const hash = async (t: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map(b => b.toString(16).padStart(2, '0')).join('');

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return say({ error: 'method' }, 405);
  try {
    const b = await req.json().catch(() => ({}));
    if (b.do === 'create') {
      const u = String(b.username ?? '').toLowerCase(), p = String(b.password ?? '');
      if (!/^[a-z0-9_]{3,14}$/.test(u)) return say({ error: 'username' }, 400);
      if (p.length < 8 || new TextEncoder().encode(p).length > 72) return say({ error: 'password' }, 400);
      const hour = new Date(Date.now() - 3600e3).toISOString();
      const who = await hash(key + (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim());
      await db.from('signup_log').delete().lt('at', hour);
      const { count, error: e1 } = await db.from('signup_log').select('id', { count: 'exact', head: true }).eq('who', who);
      if (e1) throw e1;
      if ((count ?? 0) >= 30) return say({ error: 'busy' }, 429);
      const { error: e2 } = await db.from('signup_log').insert({ who });
      if (e2) throw e2;
      const { error } = await db.auth.admin.createUser({ email: u + '@players.tossup-trivia.vercel.app', password: p, email_confirm: true, user_metadata: { username: u } });
      if (error) {
        if (error.code === 'email_exists' || /already/i.test(error.message)) return say({ error: 'taken' }, 409);
        if (error.code === 'weak_password') return say({ error: 'password' }, 400);
        throw error;
      }
      return say({ ok: true });
    }
    if (b.do === 'delete') {
      const { data, error } = await db.auth.getUser(String(b.token ?? ''));
      if (error || !data.user) return say({ error: 'signin' }, 401);
      const { error: e } = await db.auth.admin.deleteUser(data.user.id);
      if (e) throw e;
      return say({ ok: true });
    }
    return say({ error: 'unknown' }, 400);
  } catch (e) {
    console.error(e instanceof Error ? e.message : JSON.stringify(e));
    return say({ error: 'server' }, 500);
  }
});
