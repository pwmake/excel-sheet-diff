import {
  type AuthEnv,
  buildSessionCookie,
  signSessionToken,
  verifyPassword,
} from '../_lib/auth';

export const onRequestPost: PagesFunction<AuthEnv> = async (context) => {
  const { request, env } = context;

  if (!env.APP_PASSWORD) {
    return new Response(JSON.stringify({ ok: true, authEnabled: false }), {
      status: 200,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  }

  if (!env.SESSION_SECRET) {
    return new Response(
      JSON.stringify({ error: 'Server auth environment variable SESSION_SECRET is not configured.' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } },
    );
  }

  let password = '';
  try {
    const body = (await request.json()) as { password?: unknown };
    if (typeof body.password === 'string') {
      password = body.password;
    }
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid request body.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const valid = await verifyPassword(password, env.APP_PASSWORD);
  if (!valid) {
    return new Response(JSON.stringify({ error: 'Incorrect password.' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  }

  const token = await signSessionToken(env.SESSION_SECRET);
  const isSecure = new URL(request.url).protocol === 'https:';

  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      'Set-Cookie': buildSessionCookie(token, isSecure),
    },
  });
};
