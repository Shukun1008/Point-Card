# Point Card — free pilot setup

This is a mobile-friendly installable web app for REST IN ART and ART & ADDA. It uses GitHub Pages for static hosting and Supabase's free tier for data/authentication. Free tiers have quotas and may change; this is not a guarantee of unlimited free service.

## Included
- Separate REST IN ART and ART & ADDA cards, each with 8 points.
- Customer-specific private link and QR code.
- Staff email/password sign-in.
- Staff can create cards, add points, and redeem the ART & ADDA reward.
- Recent cards list and basic transaction audit trail.
- Installable PWA / Add to Home Screen.

**Not included yet:** native Apple Wallet / Google Wallet passes, payment integration, automated SMS/WhatsApp, multiple staff permissions, or a configured REST IN ART reward. Café reward is currently “free item of customer's choice” after 8 points. Staff should confirm the item at redemption.

## 1. Create Supabase project
1. Create a project at https://supabase.com/ and choose the free plan.
2. In Project Settings → API, copy the Project URL and the `anon` / publishable key.
3. Open `app.js` and replace:
   - `YOUR_SUPABASE_PROJECT_URL`
   - `YOUR_SUPABASE_ANON_KEY`
   Never put a `service_role` key in this app.

## 2. Create the database
1. In Supabase, open SQL Editor → New query.
2. Paste the entire contents of `supabase-schema.sql`.
3. Run it. It creates the tables, row-level security, and protected RPC functions.

## 3. Create the first staff login
1. In Supabase → Authentication → Users, choose Add user and create your owner/staff email and password.
2. Copy that user's UUID.
3. In SQL Editor, run this statement after replacing the UUID:

```sql
insert into public.pc_staff(user_id, active)
values ('PASTE-AUTH-USER-UUID-HERE', true);
```

Only users listed in `pc_staff` can run staff operations. To add another staff member, create their Auth user and insert their UUID too. Disable access by setting `active=false`.

## 4. Publish on GitHub Pages
1. Create a private or public GitHub repository named `point-card`.
2. Upload `index.html`, `styles.css`, `app.js`, `manifest.webmanifest`, `sw.js`, and `icon.svg`. (You can also upload the SQL and setup docs for safekeeping.)
3. In repository Settings → Pages, choose Deploy from a branch, select `main` and `/ (root)`, then Save.
4. Open the published HTTPS URL. Sign in as staff and create a test card for each business.

GitHub Pages is public static hosting even if the repository is private on eligible plans. Do not put customer records or secrets in the repository. The Supabase anon key is designed to be public; database permissions and RPC checks protect the data.

## 5. Test before launch
- Create one test customer card for each business.
- Open each customer link in a private/incognito browser.
- Add points as staff and verify the customer view updates.
- Test ART & ADDA redemption at 8 points.
- Confirm REST IN ART redemption remains disabled until its reward is decided.
- Check that a signed-out user cannot create cards, add points, view the staff list, or redeem.

## Staff operating rules
- Award one point only after the business has verified the qualifying visit/purchase. The café currently has no minimum bill threshold, as requested.
- Do not share a customer's card link publicly; it acts as a bearer credential.
- If a customer loses their link, staff can find their card in Recent Cards and copy the link from the QR in a later admin enhancement. For now retain the original link/QR.
- Never use a screenshot as proof of unused points; staff must load the live card.
- Do not issue points twice for the same visit. The transaction log records staff actions.
- A card at 8 points cannot receive more points until redeemed; ART & ADDA can then be reset by redeeming the reward.
