/**
 * One-time Gmail setup: lets the website send booking emails as your Gmail through the Gmail API
 * (HTTPS, so it works on Railway without a domain). See docs/EMAIL_SETUP.md, "Gmail API".
 *
 *   node scripts/gmail-setup.js
 *
 * Needs GMAIL_CLIENT_ID and GMAIL_CLIENT_SECRET (from Google Cloud → Credentials → OAuth client, type
 * "Desktop app") in backend/.env, or passed as: node scripts/gmail-setup.js <client id> <client secret>
 * It opens Google's sign-in page; you allow "Send email on your behalf"; it prints GMAIL_REFRESH_TOKEN.
 * The token is shown only here, on your own computer. Treat it like a password.
 */
const http = require('http');
const crypto = require('crypto');
const { exec } = require('child_process');
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env'), quiet: true });

const clientId = process.argv[2] || process.env.GMAIL_CLIENT_ID;
const clientSecret = process.argv[3] || process.env.GMAIL_CLIENT_SECRET;
if (!clientId || !clientSecret) {
  console.error('Add GMAIL_CLIENT_ID and GMAIL_CLIENT_SECRET to backend/.env first (see docs/EMAIL_SETUP.md), then run this again.');
  process.exit(1);
}

const SCOPE = 'https://www.googleapis.com/auth/gmail.send'; // send only: the website cannot read your mail
const state = crypto.randomBytes(16).toString('hex');
const verifier = crypto.randomBytes(48).toString('base64url');
const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  if (url.pathname !== '/') {
    res.writeHead(404).end();
    return;
  }
  const done = (status, message) => {
    res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(`<!doctype html><meta charset="utf-8"><title>Gmail setup</title><body style="font-family:sans-serif;max-width:32rem;margin:4rem auto;line-height:1.5"><h1 style="font-size:1.4rem">${message}</h1><p>You can close this tab and go back to the terminal.</p></body>`);
  };
  if (url.searchParams.get('state') !== state) return done(400, 'This sign-in link is out of date. Run the setup again.');
  if (url.searchParams.get('error')) {
    done(400, 'Access was not allowed.');
    console.error(`\nGoogle says: ${url.searchParams.get('error')}. Run the setup again and click Continue / Allow.`);
    server.close();
    process.exitCode = 1;
    return;
  }
  const { port } = server.address();
  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: url.searchParams.get('code') ?? '',
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: `http://127.0.0.1:${port}`,
        grant_type: 'authorization_code',
        code_verifier: verifier,
      }),
    });
    const body = await tokenRes.json();
    if (!tokenRes.ok || !body.refresh_token) {
      done(500, 'Google did not give a sending key.');
      console.error(`\nGoogle refused (${body.error ?? tokenRes.status}): ${body.error_description ?? 'no refresh token was returned'}.`);
      console.error('If you allowed this app before, remove it at https://myaccount.google.com/permissions and run the setup again.');
      process.exitCode = 1;
    } else {
      done(200, 'Done! The website can now send email as your Gmail.');
      console.log('\nSuccess. Add these to Railway → your service → Variables (and to backend/.env to use them on this computer):\n');
      console.log(`GMAIL_USER=<the Gmail address you just signed in with>`);
      console.log(`GMAIL_CLIENT_ID=${clientId}`);
      console.log('GMAIL_CLIENT_SECRET=<the same client secret you used here>');
      console.log(`GMAIL_REFRESH_TOKEN=${body.refresh_token}`);
      console.log('\nKeep the refresh token private: anyone with it (and the client secret) can send email as you.');
      console.log('Then check it works:  node scripts/test-email.js you@example.com');
    }
  } catch (err) {
    done(500, 'Could not reach Google.');
    console.error(`\nCould not reach Google: ${err.message}`);
    process.exitCode = 1;
  } finally {
    server.close();
  }
});

server.listen(0, '127.0.0.1', () => {
  const { port } = server.address();
  const auth = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  auth.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: `http://127.0.0.1:${port}`,
    response_type: 'code',
    scope: SCOPE,
    access_type: 'offline',
    prompt: 'consent',
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
  }).toString();
  console.log('Opening Google sign-in in your browser. Sign in with the Gmail the website should send from.');
  console.log('If Google says "Google hasn\'t verified this app", click Continue (it is your own app).\n');
  console.log(`If the browser does not open, copy this link into it:\n${auth}\n`);
  const open = process.platform === 'win32' ? `start "" "${auth}"` : process.platform === 'darwin' ? `open "${auth}"` : `xdg-open "${auth}"`;
  exec(open, () => {});
});
