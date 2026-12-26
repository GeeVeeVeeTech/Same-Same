// Scheduled Supabase Edge Function: the Daily Letter's day-end job.
//
// Schedule it shortly after midnight UTC (see the README). It asks the app's
// server to recompute yesterday's scores against everyone who played, and to
// store final_score and rank. The scoring itself lives in the app's API route
// (src/server/daily.ts), so there is one implementation of the rules.
//
// Secrets (supabase secrets set ...):
//   APP_API_URL        the server that hosts the API routes, e.g. https://same-same.expo.app
//   DAILY_CRON_SECRET  the same value as DAILY_CRON_SECRET on that server
//
// Running it twice, or late, is harmless: the recompute always gives the same result.

Deno.serve(async (request: Request) => {
  const base = Deno.env.get('APP_API_URL')?.replace(/\/+$/, '');
  const secret = Deno.env.get('DAILY_CRON_SECRET');
  if (!base || !secret) {
    return new Response(JSON.stringify({ error: 'APP_API_URL and DAILY_CRON_SECRET must be set.' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // Optional body { "date": "YYYY-MM-DD" } to finalize an earlier day by hand.
  let body = '{}';
  try {
    const given = await request.json();
    if (given && typeof given.date === 'string') body = JSON.stringify({ date: given.date });
  } catch {
    // No body: yesterday.
  }

  const response = await fetch(`${base}/api/daily/finalize`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-cron-secret': secret },
    body,
  });
  return new Response(await response.text(), { status: response.status, headers: { 'Content-Type': 'application/json' } });
});
