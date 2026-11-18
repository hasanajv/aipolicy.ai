# Switching on "Continue with WhatsApp" — step-by-step guide for the owner

Owner decision of 18 November 2026 (night, item 3): "make it ready and will install much later". Everything on the
aipolicy side is ready and **switched off**. Until you finish the steps below, the website's sign-in page offers e-mail
only and shows "WhatsApp sign-in is not switched on yet". Nothing here needs a programmer. Plan about one hour, plus the
time Meta takes to check your business and your message template (often a day or two).

What it does: a reader types their mobile number, receives a six-digit code by WhatsApp and types it to sign in to the
same free reader account they could open with an e-mail address. The code works once and expires after 10 minutes.

What it costs: Meta charges per "authentication" message it delivers. Check the current price per country on Meta's
WhatsApp pricing page before switching on (see also `docs/LAUNCH-CHECKLIST.md`, running costs).

---

## Part 1 — at Meta (about 30 minutes, then wait for Meta's checks)

### Step 1. A Meta business account

1. Go to **business.facebook.com** and sign in with your Facebook account (or create one).
2. Choose **Create account**, enter the business name **aipolicy**, your name and a business e-mail address
   (info@aipolicy.ai once it exists).
3. In **Business settings → Business info**, fill in the address and website (https://aipolicy.ai).
4. Optional but recommended: **Security centre → Start verification** (business verification). Without it Meta limits
   how many people you can send codes to each day.

### Step 2. A Meta app with WhatsApp

1. Go to **developers.facebook.com → My apps → Create app**.
2. Choose the use case **"Connect with customers through WhatsApp"** (type *Business*), name it "aipolicy sign-in" and
   select your aipolicy business account.
3. Open the app; in the left menu you now see **WhatsApp → API Setup**.

### Step 3. The phone number that sends the codes

1. In **WhatsApp → API Setup**, under **Step 5 "Add a phone number"**, choose **Add phone number**.
2. Use a number that is **not** already used in the normal WhatsApp or WhatsApp Business app on a phone (a new SIM
   or a landline that can receive a call or text works). Display name: **aipolicy**.
3. Confirm the number with the code Meta sends by text or call.
4. Back on **API Setup**, select that number in the "From" list. Below it Meta shows the **Phone number ID** (a long
   number such as 106540352242922). **Write it down** — this is *not* the phone number itself.

### Step 4. The message template (the text that carries the code)

1. Go to **WhatsApp Manager** (business.facebook.com → WhatsApp accounts → your account → **Message templates**).
2. **Create template**. Category: **Authentication**. Name: **aipolicy_sign_in_code** (lower case, underscores).
   Language: **English**.
3. Code delivery: **Copy code** button. Meta writes the text itself ("*123456* is your verification code."). You may
   tick "Add security recommendation" and set "expires in 10 minutes".
4. **Submit**. When the status says **Active – Quality pending** or **Approved**, it can be used. Write down the
   template name and its language code (for English: **en**; if Meta lists it as English (US), the code is **en_US**).

### Step 5. A permanent access token

A token from the API Setup page stops working after 24 hours, so make a permanent one:

1. **Business settings → Users → System users → Add**. Name "aipolicy server", role **Admin**.
2. Select it, choose **Assign assets → Apps → aipolicy sign-in → Full control**, and **Assign assets → WhatsApp
   accounts → your account → Full control**.
3. Choose **Generate new token**, select the app, expiry **Never**, and tick the two permissions
   **whatsapp_business_messaging** and **whatsapp_business_management**.
4. Copy the token (a long text starting with "EAA…"). **Do not e-mail it or paste it into a chat.** You will paste it
   into the admin panel in Part 2; keep a copy in your password manager.

---

## Part 2 — in the aipolicy admin panel (about 5 minutes)

Sign in to the admin panel with your Super Administrator account (only a Super Administrator can do these steps).

### Step 6. Paste the token

1. Go to **Settings → Configuration** and scroll to **Secrets (write-only)**.
2. In the row **WhatsApp Business access token**, choose **Set**, paste the token, and choose **Store encrypted**.
   The panel never shows the token again (only "Set", by whom and when). If the row says the server key is missing,
   ask the engineer to add `CONFIG_SECRETS_KEY` to the server first (`deploy/update.sh` does it).

### Step 7. Fill in the three WhatsApp values

Still in **Settings → Configuration**, in the group **Reader sign-in**:

1. **WhatsApp phone number ID** → **Change** → the Phone number ID from step 3 → **Save**.
2. **WhatsApp message template name** → the template name from step 4 (e.g. `aipolicy_sign_in_code`).
3. **WhatsApp template language** → `en` (or the code Meta shows, e.g. `en_US`).

The box at the top of the group now says what is still missing. When nothing is missing it says
"Everything is filled in; switch it on below when you are ready."

### Step 8. Switch it on

1. **WhatsApp sign-in** → **Change** → tick **On** → optionally write a reason ("Meta set-up finished") → **Save**.
2. The box now reads **"WhatsApp sign-in is on."** It applies at once; no restart is needed.

To switch it off again at any time: the same setting, **Off**. Readers who signed in with WhatsApp keep their account
and can still sign in by e-mail if they added an address.

---

## Part 3 — test it (5 minutes)

1. Open **https://aipolicy.ai/auth/** in a private browser window. You should now see **Continue with WhatsApp**.
2. Choose it, enter **your own** mobile number in international form (e.g. +41 79 123 45 67) and choose **Send me a
   code by WhatsApp**.
3. Within a minute WhatsApp shows a message from **aipolicy** with a six-digit code. Type it on the page: you are
   signed in to a reader account.
4. On the account page, the sign-in methods list shows **WhatsApp** with your number.

If it does not work:

| What you see | What it means | What to do |
|---|---|---|
| No "Continue with WhatsApp" button | Switched off or a value is missing | Settings → Configuration: the box in **Reader sign-in** says what is missing |
| "This number cannot receive WhatsApp messages" | Meta says the number is not on WhatsApp, or (while your Meta app is in test mode) the number is not on Meta's list of test recipients | Try a number that has WhatsApp; in test mode add it under **API Setup → To** |
| "The code could not be sent just now…" | Meta refused the request: token expired or without permissions, wrong phone number ID, or the template is not approved yet | Repeat step 5 (permissions) or check the template status; the server log shows only Meta's error number, never the phone number or the code |

**First real test:** this connection was written from Meta's published request format and has not yet been tried
against Meta's servers. Please do the test above before announcing the option to readers, and tell the engineer the
result.

---

## For the engineer

- Code: `api/src/account/whatsapp.ts` (`metaSender` — the Cloud API request; `resolveWhatsApp` — reads the switch and
  the values on each request; `whatsAppState` — what the admin panel shows, never a value). Route:
  `api/src/routes/account.ts`. Tests: `api/test/account-whatsapp.test.ts`.
- Where the values come from (the **environment always wins**, value by value):

  | Value | Environment variable | Configuration centre |
  |---|---|---|
  | switch | `WHATSAPP_ENABLED=1` | setting `signin.whatsapp_enabled` (Super Administrator) |
  | access token | `WHATSAPP_ACCESS_TOKEN` | secret `whatsapp_access_token` (write-only, read with `resolveSecret`) |
  | phone number ID | `WHATSAPP_PHONE_NUMBER_ID` | setting `signin.whatsapp_phone_number_id` |
  | template name | `WHATSAPP_TEMPLATE_NAME` | setting `signin.whatsapp_template_name` |
  | template language | `WHATSAPP_TEMPLATE_LANG` | setting `signin.whatsapp_template_language` (default `en`) |
  | Graph API version | `WHATSAPP_API_VERSION` (default `v21.0`) | — |

- Setting the three values in the environment no longer switches it on by itself: the switch is required
  (`WHATSAPP_ENABLED=1` or the setting). `WHATSAPP_DEV_CODES=1` (development only) still prints codes to the console.
- The privacy page describes the stored data (section 2, "Sign-in by WhatsApp", Changelog v1.13.1). App store privacy
  forms: a mobile number linked to the user must be declared once the option is on (`docs/ACCOUNT-PRIVACY-NOTE.md`, item 6).
