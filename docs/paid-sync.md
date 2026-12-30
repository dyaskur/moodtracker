# Paid cloud sync

Everything on the device stays free. Cloud sync needs a plan, bought in the Android app through Google Play. The plan belongs to the MoodTracker account, so it also works on the website. It is **off** until `PLAY_BILLING` is `on`; until then the server and the apps behave as before.

| Plan | Product in Play | Price | Photos |
| --- | --- | --- | --- |
| Lifetime | One-time product `cloud_lifetime` | US$2.99 for the first 1,000 buyers, then US$5.99 | 500 MB |
| Premium | Subscription `cloud_premium` | US$4.99 a year | 5 GB |

Only the server decides who has a plan. It asks Google about each purchase, accepts it only for the account that started the checkout, and asks again every six hours of use. That catches renewals, refunds and expiry. If Google can't be reached or doesn't know a purchase it confirmed before, that keeps working until three days after the last successful check, also when a yearly renewal falls in that time. Someone who was away longer waits until Google answers. A subscription that is on hold or paused is asked about again every ten minutes of use, so it comes back by itself.

Someone can also subscribe again in the Play Store, outside the app. The app finds that at its next start and the server confirms it. Google refunds it if the app isn't opened within three days. When a plan ends, the journal stays on every device, changes wait there, and the cloud copy is kept.

The first 1,000 is counted on our server. Play can't limit an offer across all buyers. A modified app could still ask Play for the launch offer, so end the offer in Play Console once it is sold out. A slow payment can also finish after the half hour that a checkout holds a place. That buyer keeps the launch price and the plan, so a few more than 1,000 are possible.

## Set up Google Play

1. Upload a signed build with the billing library to a testing track. Products can't be made before that.
2. **One-time product** `cloud_lifetime`: a buy purchase option with the ID `buy` at US$5.99, and on it a discount offer with the ID `launch` at US$2.99.
3. **Subscription** `cloud_premium`: an auto-renewing base plan with the ID `annual`, one year, US$4.99, and no offers.
4. Make a Google Cloud service account, enable the Google Play Android Developer API in its project, and invite its address in Play Console → Users and permissions. It needs to view financial data and manage orders and subscriptions. Access can take a day to start working.
5. Add testers under Settings → License testing. Their purchases are free and don't count towards the 1,000, apart from the half hour that every started checkout holds a place.

## Switch it on, in this order

1. **Merge and deploy the code.** It works without the new tables while billing is off.
2. **Apply the migration** to the production database: `npx wrangler d1 execute <database> --remote --file migrations/0002_play.sql`, from `cloud/`. Export a copy first with `npx wrangler d1 export <database> --remote --output backup.sql`; that file holds private journals. Apply it once: it is not tracked, so a second run fails at its first table, and `wrangler d1 migrations apply` would try it again.
3. **Keep earlier users free**, just before the switch:
   ```sql
   INSERT INTO cloud_grants SELECT id, 'lifetime' FROM users WHERE true ON CONFLICT DO NOTHING;
   UPDATE cloud_grants SET plan = 'premium' WHERE user_id = (SELECT id FROM users WHERE email = '<your address>');
   ```
4. In the Pages project's **production** settings, add the secret `PLAY_SERVICE_ACCOUNT` (the service account's JSON key) and the variable `PLAY_BILLING` = `on`. Then deploy again.
5. With a license tester, check: buy, cancel, a declined and a slow test card, a refund, renewal (test years last minutes), restore on a second phone, and sync on the website.

To stop, remove `PLAY_BILLING` and deploy again. Sync is then free for everyone, with the old limits of 100 MiB per account and 1 GiB in total.

## Not here yet

- Google's real-time notifications, which would confirm a purchase from the Play Store without the app.
- WebP photos, which are smaller. This version reads them but still makes JPEG, because one WebP photo stops the sync of an app version that can't read it. Switch in `src/lib/photos.ts` once nobody uses such a version.
- Buying on an iPhone or on the website. Both show the plan of the account.
- Cloudflare's free database is limited to 5 GB, and a paid one to 10 GB. Watch its size as people join.
