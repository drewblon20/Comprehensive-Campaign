# University sign-in (WorkOS)

University sign-in is a separately billed add-on. The code stays off until the WorkOS keys are added.

## One-time platform setup
1. Create a WorkOS account at workos.com. The Staging environment is free for testing.
2. WorkOS dashboard → Redirects: add `https://comprehensive-campaign.vercel.app/api/sso/callback`
   (in Staging for testing, and in Production when going live).
3. WorkOS dashboard → API Keys: copy the API key and the Client ID.
4. Vercel → project comprehensive-campaign → Settings → Environment Variables (Production):
   - `WORKOS_API_KEY` = the API key (secret: enter it only in Vercel)
   - `WORKOS_CLIENT_ID` = the Client ID
5. Redeploy. `APP_URL` is already set.

## Per university
1. WorkOS → Organizations → create the university, with its email domain(s).
2. Send the university's IT team the WorkOS Admin Portal setup link (Organization → Invite admin); they connect their login (Okta, Entra ID, Shibboleth/SAML, Google).
3. CC super admin → Admin → the account → University sign-in: paste the WorkOS organization id (`org_…`) and the email domain(s).
4. Admin → the account → Features: turn on "University sign-in (SSO)".

Only people already on the account, or with an open invite, can sign in this way.
The "Sign in with your university" link appears on the login page once at least one account is connected.
