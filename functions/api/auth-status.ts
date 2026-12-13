import { type AuthEnv } from '../_lib/auth';

export const onRequestGet: PagesFunction<AuthEnv> = async (context) => {
  const authEnabled = Boolean(context.env.APP_PASSWORD);
  return new Response(JSON.stringify({ authEnabled }), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });
};
