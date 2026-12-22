# De Crown Cottage testing runbook

## Current gate

On 21 December 2026 the owner confirmed that the linked Supabase project holds development data. Its primary branch is labelled **production** by the Supabase CLI. This run used read-only queries and a dry run. Never infer scope from a local link on another checkout. If the project begins serving real users, provision an isolated test project before continuing.

The project sent Auth redirects to **https://main-student-housing.netlify.app**. Both email callback routes, reset page and payment return redirect responded there. This confirms routing. The deployed commit, secret scopes and mailbox delivery are still unverified. GitHub's default branch is `main`. It differs from `feature/student-journey-refresh`, which contains the accepted work through `ccb47dd5d6b248c35974814f68ad98a895508e3b`.

## Repeatable checks

Use Node 24, the installed repository dependencies and the Supabase CLI login with project read access. From the repository root in PowerShell, check the reference privately against the development project's dashboard. The script never infers a target or reads credentials from a file unless explicitly selected.

```powershell
node scripts/testing-readiness.mjs
$ref = (Get-Content -Raw supabase/.temp/linked-project.json | ConvertFrom-Json).ref
$site = 'https://main-student-housing.netlify.app'
node scripts/testing-readiness.mjs --env .env --test-ref $ref --test-site $site --paystack
```

The first command prints the ordered files offline. The second checks hosted settings, grants, migration history, Storage, test subaccounts, auth redirects and webhook rejection. It accepts a plain env file with literal values. Localhost in the developer file is allowed when the project is explicitly pinned. Supply the actual branch URL if using a separate test deploy. Never point probes at a live site. No API keys, staff rows, account codes, transaction references or raw provider errors are printed. A nonzero result means at least one check needs attention. A partial run cannot certify skipped services.

The webhook probe uses invalid JSON with a random nonce. It expects 401 before parsing unsigned input and 400 after valid signing, before claiming any event. Redirect checks use invalid tokens with no user address. No email, checkout, allocation or refund is requested. A real delivery remains a separate test.

## Migration application plan

The read-only remote history query matched **49 consecutive versions**, from `20261025075850` through `202612200010_finance_review.sql`. The CLI dry run independently returned the pending suffix (12 migrations including the contact validation and room directory additions). Apply the full ordered suffix in one maintenance window. Existing versions mix 14 and 12 digits, so preserve filename ordering.

| Order | Pending migration | Dependency and result |
|---|---|---|
| 1 | `202612210001_activity_and_permissions.sql` | Uses staff, audit and finance objects through 200010. Adds attribution, immutable history and booking guards. |
| 2 | `202612210002_financial_ledger.sql` | Uses those guards and existing payment attempts. Adds ledger events, delivery claims and reconciliation. |
| 3 | `202612210003_audit_centre.sql` | Uses ledger and staff records. Adds owner activity views and updates reconciliation and scheduled pricing. |
| 4 | `202612210004_commission_schedule.sql` | Adds effective bands, reserve display terms, quote snapshots, test payout mode and checkout evidence. |
| 5 | `202612210005_cancellation_reviews.sql` | Links decisions to verified payments and both split entries. Records liabilities only. |
| 6 | `202612210006_financial_reporting.sql` | Uses bands, ledger events and decisions for statements, public fee previews and reserve protection. |
| 7 | `202612210007_confirmed_check_in.sql` | Replaces the cancellation projection and adds staff-confirmed arrival evidence and decision guards. |
| 8 | `202612210008_portal_notifications.sql` | Uses booking dates, listing, payment and staff workflows for notices, read state and allocation alerts. |
| 9 | `202612210009_property_operations.sql` | Extends publication and intervention workflows, including institution corrections. |
| 10 | `202612210010_booking_visibility.sql` | Uses confirmed dates and physical inventory for account-scoped reads. |
| 11 | `202612210011_listing_contact.sql` | Adds `listing_phone_validated`, `save_landlord_contact` RPC, and submission contact triggers on properties and detail submissions. |
| 12 | `202612210012_room_directory.sql` | Extends `stay_directory` and adds `room_directory` RPC for scoped room-level occupancy and resident visibility. |

1. Reconfirm the project reference, obtain a recoverable snapshot, pause test activity and keep checkout off during rollout. The required extensions `pgcrypto`, `btree_gist`, `pg_trgm` and `pg_cron` were present. All four jobs were active, covering academic sessions, hold monitoring, login cleanup and due pricing. Do not reschedule them.
2. Use the pinned CLI 3.0.0 from the checkout. A bare linked target did not resolve on this machine. Both commands below explicitly select the reviewed reference. Recheck the pending suffix immediately before application.

```powershell
$cli = 'node_modules/.bin/supabase.cmd'
& $cli migration list "--remote=$ref"
& $cli db push "--remote=$ref" --dry-run --skip-vault
```

3. Stop on any unknown, missing or reordered version, an unexpected target, or any object collision. Reconcile separately. Never reset, skip versions, repair history to force a match, or run seed data on the shared project.
4. **Future application only.** After explicit approval for the isolated test database and snapshot verification, the operator runs `& $cli db push "--remote=$ref" --skip-vault` and reviews the CLI's target prompt. This step was not executed. If interrupted, keep checkout paused, inspect the last recorded version and dry-run the remaining suffix. Preserve applied files. Resolve failures through a reviewed forward fix or recovery into a separate test project.
5. Repeat the history check. Expect zero pending versions and the catalogue checks for new triggers, RPCs and protected tables to pass. Run the twelve SQL suites against a disposable migrated copy with pgTAP. Do not run fixture suites in the shared development project. Review Storage policy differences separately. Then verify the matching application build before enabling test checkout.

## Supabase checks and outstanding differences

- **Auth** — Email signup and confirmation are enabled. Site URL should be the test origin. Allow `<test-origin>/**` for the exact test host, including the query-bearing `/auth/confirm` and `/auth/recover` paths. Both preserved their intended destinations on this project. Check the hosted signup template against [confirmation.html](../supabase/templates/confirmation.html), including RedirectTo and TokenHash. Keep recovery linked through Supabase’s confirmation URL to `/auth/recover`, then `/auth/reset-password`. See [email setup](auth-email-setup.md). Confirm SMTP sender and delivery to both test inboxes. No real email was sent.
- **Roles** — The profile creation and provider promotion triggers exist. Expect an initial student profile and role `provider` after landlord onboarding. Verify metadata never creates staff authority. One active owner exists. Use that account for finance tests or create a named finance tester through the owner workspace. Bootstrap environment values only seed an empty staff directory.
- **Access** — Anonymous staff queries returned 401 with database permission denial. A zero-row server query succeeded. Profile, provider, evidence, staff, audit, obligation and allocation tables have RLS. Four inventory tables (`room_features`, `property_room_features`, `room_occupancy_slots`, `property_room_inventory_events`) rely on revoked client grants. The catalogue check found no direct client table privileges there. Retest with two signed-in identities. Keep service credentials server-only.
- **Storage** — All four expected buckets were private with matching limits. `property-detail-staging` and `property-images` allow JPEG, PNG and WebP up to 4,194,304 bytes. `application_documents` allows those images and PDF up to 900,000 bytes. Use an image for a passport. `agency-publications` accepts only PDF up to 900,000 bytes. Exercise application and agency document access through the app. Verify the intended recipient can open the document, another account cannot, and an anonymous public object URL fails. Published photos are served via the application image route.
- **Storage policy review required** — Three additional authenticated policies named `property owners can upload property images`, `property owners can update property images` and `property owners can delete property images` exist on `storage.objects`. Their ownership check lacks the editable-state restrictions in the repository policies. No policies were changed. On an isolated copy, record current definitions and test a synthetic owner’s draft, submitted and published listings. Confirm changes are denied on submitted and published photos and across owners. If broader access is unintended, review a separate forward migration to tighten these grants. The ten pending files do not remove this difference.

## Netlify and Paystack configuration

Inspect the deploy details for the candidate commit and test branch `feature/student-journey-refresh`. If that branch is not enabled, use a dedicated testing context when separately authorized. Never repoint the published branch for this exercise. Keep the Next.js build at the app root with `npm ci` for locked dependencies and `npm run build`. Use Node 24 for this test run. Preserve the Next.js server routes and the current Netlify configuration. Ensure branch protection, authentication and rewrites leave the exact webhook endpoint publicly reachable over HTTPS.

| Variable | Netlify scope | Test value |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | Builds and Functions | Exact confirmed HTTPS test origin, with no path. Local .env uses localhost. |
| `NEXT_PUBLIC_SUPABASE_URL` | Builds and Functions | Confirmed development project URL, defined once. The developer file currently repeats the same value. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Builds and Functions | Matching public project key |
| `SUPABASE_SECRET_KEY` | Functions | Matching server key, stored privately |
| `PAYSTACK_TEST_SECRET_KEY` | Functions | Dedicated test API secret. Existing key passed a read-only list request. |
| `PAYSTACK_TEST_WEBHOOK_SIGNING_SECRET` | Functions | Complete test signing secret beginning with `whsec_`. Current local value fails this format check. |
| `EXACT_ROOM_PAYMENT_MODE` | Functions | `test` |
| `EXACT_ROOM_PAYMENTS_ENABLED` | Functions | `false` during preparation. Use `true` only in the test context after prerequisites. The local file currently has test checkout enabled. |
| `EXACT_ROOM_LIVE_PAYMENTS_ENABLED`, `EXACT_ROOM_FINANCIAL_TERMS_APPROVED` | Functions | Both `false` |
| `PAYSTACK_SECRET_KEY`, `PAYSTACK_LIVE_SECRET_KEY`, `PAYSTACK_LIVE_WEBHOOK_SIGNING_SECRET` | All | Unset, including inherited values |
| `ADMIN_LOGIN_EMAIL`, `ADMIN_LOGIN_PASSWORD`, `ADMIN_STAFF_JSON` | Functions | Optional bootstrap only for a fresh database |

Use the Netlify environment settings for runtime secrets. Never commit values in TOML. Rebuild the test context after changing public values or scopes. Verify the deploy log and Functions configuration without copying values to a ticket. Keep unrelated contexts isolated.

1. In Paystack **test mode**, configure the endpoint `https://main-student-housing.netlify.app/api/payments/paystack/webhook` only if that site runs the intended build. For a separate branch deploy, replace the origin everywhere. The browser return URL is `<test-origin>/book/payment/verify`. The webhook and browser return serve different purposes.
2. Set the test signing secret in a private env file and the test Functions context. Use the signing secret for timestamped Paystack-Signature messages. Legacy x-paystack-signature uses the test API secret. The deployed endpoint accepted the legacy probe. Timestamped validation is tested locally and needs the correct hosted secret. Keep clocks synchronized.
3. The test integration returned **zero subaccounts**. In the same Paystack test workspace, provision one distinct test subaccount per participating landlord using permitted test details. Verify ownership and NGN currency, test domain, active and verified status. Never invent a code or use live bank details. If test verification is unavailable, get confirmation from Paystack before proceeding. The checker requires explicit verification.
4. After migrations, the owner or finance tester opens `/admin/payments` → **Provider payout setup** for the verified landlord, records the test ACCT code and reason, then marks the account active. Check the provider identity separately. The script checks that all active test mappings belong to independently verified Paystack codes. A code saved by the UI alone does not establish verification.
5. The gateway receives the full obligation in kobo, the landlord subaccount, a transaction charge equal to the separate student service fee, and bearer `account`. Compare Paystack’s actual fee to the ledger, never a guessed percentage. No test settlement should be represented as a real payout.

## Real-account rehearsal

Use separate browser profiles for the owner, landlord and student. Use controlled email inboxes and synthetic, non-sensitive evidence. Record the test build SHA, time in Lagos, pass/fail and sanitized observations per step. Keep record IDs and references private. Start only after migration, deployment and payment gates pass.

| Step | Action | Expected evidence |
|---|---|---|
| 1 | Create a landlord account at `/signup`, check unconfirmed sign-in, open the email and sign in. | The email link stays on the test origin and leads into landlord onboarding. |
| 2 | Complete `/provider/onboarding` and sign in again. | One provider linked to the profile. Landlord pages open and staff pages remain restricted. |
| 3 | At `/provider/properties/new`, submit a synthetic property for an institution with an open session. Use one single room, annual rent ₦300,000 and a required fee of ₦10,000. Upload a valid photo and also try an invalid file. | Draft photo remains private. Submission reaches review and leaves no duplicate listing. |
| 4 | In `/admin/reviews`, verify the landlord and approve details. Map the verified test subaccount in Payments. | Approval alone leaves the property unpublished. The provider receives the decision. |
| 5 | Review the proposed physical room code and capacity in the publication workflow. Select a unique code with one slot and confirm the institutional session. | Exactly one physical room is registered when the publication operation completes. |
| 6 | Explicitly publish and check `/explore` in a fresh browser. | One listing, correct price, authorized photo and one available slot. |
| 7 | Register a student in another inbox, confirm the email and complete the profile. Request recovery at `/auth/recovery`, follow the email and change the password. | New password works, old password fails. Student has no staff or landlord access. |
| 8 | Select the property, room and session. Create a fresh hold. | At the initial 8% band, service fee is ₦24,000 and student total is ₦334,000. Landlord gross is ₦310,000. Reserve deduction is zero. If the schedule changed, use the quoted revision. |
| 9 | In a later authorized test session only, verify Paystack indicates test mode and use [Paystack test instruments](https://paystack.com/docs/payments/test-payments/). | Reference starts with dccr_. NGN total is 33,400,000 kobo, transaction charge 2,400,000 kobo. Never enter real payment details. |
| 10 | Return through the callback and wait for charge.success. Recheck the payment status. If available, resend that same event once from the test dashboard. | One verified ledger payment and one allocation. Repeated delivery has no duplicate financial effect. If allocation remains pending, inspect the exception queue before continuing. |
| 11 | Compare student `/account/bookings`, landlord property oversight and `/provider/reports`, plus agency payments, reservations and ledger. | Same booking, room, slot and amounts. Student total equals both gross splits. Net agency amount equals ₦24,000 less actual processor fees. Landlord sees Coming Soon for reserves and cannot cancel. |
| 12 | Follow personal and agency inbox links. Mark one item read. Check another user’s inbox. Test private evidence and agency PDFs with owner, recipient and unrelated accounts. | Each user sees only permitted records. Read state stays personal. Restricted evidence stays unavailable to other identities. |
| 13 | Owner or finance records a verified arrival date with evidence, at least seven days ahead. Student submits a change-of-mind cancellation within 48 hours of payment. | One case, notification and provisional or confirmed calculation. No decision may bypass a missing verified date. |
| 14 | Owner reviews the case, evidence, split amounts and response. Approve only the synthetic booking. Check booking status, availability, notifications, owner activity and refund report. | Full ₦334,000 liability, ₦310,000 landlord and ₦24,000 agency shares. Booking cancelled, slot available, status approved_not_sent. No money movement. |

After step 10 and again after step 14, run the following using the private receipt reference in the local session. This only reads the **test** statement and Paystack verification API. It never invokes the allocation callback. An unmatched or absent reference stops the receipt check.

```powershell
$receipt = Read-Host 'Test checkout reference'
node scripts/testing-readiness.mjs --env .env --test-ref $ref --test-site $site --paystack --reference $receipt
```

Compare the ledger and reports CSV with separate recipient evidence. Awaiting statement is a pending result. A missing charge, variance, reversal or missing split needs investigation. Do not fabricate statement entries to obtain a match. After cancellation, historic allocation rows may remain. Confirm the slot is available through the inventory UI.

For later policy cases use separate test bookings. After 48 hours, expect 90% over 30 days, 75% at 15–30 days and 50% at 7–14 days. Under seven days requires manual review. After arrival a change of mind qualifies for zero and serious defects, breach or misrepresentation require evidence. Confirmed landlord or agency failure requires full liability. Do not alter stored times to simulate these boundaries on the shared project.

## Provider references

- [Supabase migration CLI](https://supabase.com/docs/reference/cli/supabase-db-push), [redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls) and [SMTP](https://supabase.com/docs/guides/auth/auth-smtp)
- [Netlify Functions environment scopes](https://docs.netlify.com/build/functions/environment-variables/)
- [Paystack webhooks](https://paystack.com/docs/payments/webhooks/), [split configuration](https://paystack.com/docs/payments/split-payments/) and [subaccounts](https://paystack.com/docs/api/subaccount/)
