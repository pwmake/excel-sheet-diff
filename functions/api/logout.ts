import { type AuthEnv, buildClearSessionCookie } from '../_lib/auth';

export const onRequestPost: PagesFunction<AuthEnv> = async (context) => {
  const isSecure = new URL(context.request.url).protocol === 'https:';

  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      'Set-Cookie': buildClearSessionCookie(isSecure),
    },
  });
};
