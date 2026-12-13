import {
  type AuthEnv,
  SESSION_COOKIE_NAME,
  parseCookie,
  renderLoginPage,
  verifySessionToken,
} from './_lib/auth';

export const onRequest: PagesFunction<AuthEnv> = async (context) => {
  const { request, env, next } = context;
  const url = new URL(request.url);

  // Allow auth endpoints through without a session cookie
  if (
    url.pathname === '/api/login' ||
    url.pathname === '/api/logout' ||
    url.pathname === '/api/auth-status'
  ) {
    return next();
  }

  // Allow anonymous access when APP_PASSWORD is not configured
  if (!env.APP_PASSWORD) {
    return next();
  }

  // Fail closed if password auth is enabled without a signing secret
  if (!env.SESSION_SECRET) {
    return new Response(
      'Server misconfigured: SESSION_SECRET must be set when APP_PASSWORD is configured.',
      { status: 500, headers: { 'Content-Type': 'text/plain; charset=utf-8' } },
    );
  }

  const token = parseCookie(request.headers.get('Cookie'), SESSION_COOKIE_NAME);
  if (token && (await verifySessionToken(token, env.SESSION_SECRET))) {
    return next();
  }

  // Reject unauthenticated API calls with 401 JSON
  if (url.pathname.startsWith('/api/')) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  }

  // Serve login gate HTML for page navigations; block unauthenticated JS/CSS asset fetches
  const accept = request.headers.get('Accept') || '';
  if (request.method === 'GET' && (url.pathname === '/' || accept.includes('text/html'))) {
    return new Response(renderLoginPage(), {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    });
  }

  return new Response('Unauthorized', {
    status: 401,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
  });
};
