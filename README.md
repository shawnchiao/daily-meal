# Daily Meal · 今晚吃什麼

Daily Meal suggests dinner from dishes your household already cooks. It remembers what you liked and when you last ate it, and warns you when two dishes need the same wok.

[繁體中文](README.zh-TW.md) · [Walkthrough](#one-dinner-two-accounts) · [How it works](#how-it-works) · [Run locally](#run-locally) · [Tests](#tests)

## One dinner, two accounts

The app runs as a mobile-first PWA in Traditional Chinese. These screens come from a local build with a sample menu and two test accounts.

| 1 · Start with familiar dishes | 2 · Spot a conflict |
| --- | --- |
| <img src="docs/screenshots/menu.jpg" width="280" alt="Household menu with favourite dishes, cooking methods and dates last eaten"> | <img src="docs/screenshots/tonight.jpg" width="280" alt="Three dishes plus rice, with a warning that the prawns and vegetables both need the wok"> |
| Filter by cooking method or rating and check when each dish was last on the table. | Garlic prawns, vegetables and pumpkin soup fit the portion targets. The prawns and vegetables both need the wok. |

| 3 · Swap one dish | 4 · Share the decision |
| --- | --- |
| <img src="docs/screenshots/swap.jpg" width="280" alt="Replacement choices include chicken wings and pepper tofu, with a second wok warning next to the tofu"> | <img src="docs/screenshots/shared.jpg" width="280" alt="The second account sees the saved dinner of rice, vegetables, chicken wings and pumpkin soup"> |
| Air-fried wings free up the wok. The picker flags that the tofu would still need it. | A second household member sees the saved meal after joining with an invite code. |

### Try it with someone else

1. Sign up with your email and a password of at least eight characters. The app signs you in immediately without an email verification step.
2. Choose **建立家庭** (create household). In **設定** (settings), copy the invite code. Each person has their own password.
3. In another browser profile, sign up with a different email and choose **用邀請碼加入** ([join by code](docs/screenshots/join.jpg)). Each account belongs to one household.
4. Add dishes via **新增**, choose a dish count under **今晚**, and tap **換** to swap a dish. Tap **就吃這組** to save dinner. Open **紀錄** on the second account to see the result.

If you kept the original default password on an older account, change it in **設定**. This keeps your household membership and meal history intact.

## How it works

- **Suggestions** — A [TypeScript ranking algorithm](lib/suggest/suggest.ts) weights favourites and time since the last meal. It favours combinations that meet portion targets and can cook in parallel. [Equipment matching](lib/suggest/conflict.ts) tries alternative appliances before warning that two dishes must take turns.
- **Dish entry** — AI can draft ingredients and cooking details from a name. A [second pass](lib/ai/classify-items.ts) distinguishes ingredients from seasonings. People can edit the draft, create sauce variations or enter dishes manually. Dinner selection works without a model call.
- **Household sharing** — Next.js Server Actions use Supabase Auth. [Postgres row-level security and Storage policies](supabase/migrations/20261009000000_init.sql) separate each household’s data. The service role stays on the server for registration and background images.

## Run locally

Use Node.js 24 and Docker. Start from a fresh checkout.

```sh
npm ci
npx supabase start
cp .env.example .env.local
npx supabase status
```

Copy the **local** API URL, publishable or anon key, and secret or service role key into the matching Supabase fields in `.env.local`. Keep the service role key private. Set `AI_MOCK=1` for sample AI responses without an OpenRouter account.

```sh
npm run dev
```

Open [localhost:3000](http://localhost:3000). To try real AI features, configure the OpenRouter key and models in [.env.example](.env.example) via your local environment and disable the mock. Requests can incur charges.

## Tests

The database and browser suites create accounts and sample data. Point them at a local Supabase stack.

```sh
npm test
npm run test:db
npx playwright install chromium
npm run test:e2e
npm run typecheck
npm run lint
npm run build
```

See the [feature specifications](openspec/specs/) and [model experiments and maintenance notes](docs/ai-notes.zh-TW.md) in Traditional Chinese.

### Sample photos

The walkthrough uses [Unsplash](https://unsplash.com/license) photos by [Mehmet Keskin](https://unsplash.com/photos/a-bowl-of-rice-on-a-white-background-3zplOwmV6v0), [Roni Herdyanzah](https://unsplash.com/photos/bowl-of-chicken-2s0UGIxOZEU), [Kawê Rodrigues](https://unsplash.com/photos/a-plate-of-shrimp-ntbqO-cCjIo), [James Hardman](https://unsplash.com/photos/a-bowl-of-soup-with-pumpkins-and-pumpkin-seeds-R31F-f4clnE), [Yosuke Ota](https://unsplash.com/photos/a-fresh-salad-in-a-white-bowl-JHsj-aYZi0g), [Zoshua Colah](https://unsplash.com/photos/a-white-plate-topped-with-tofu-and-peppers-amKGY6Ba16s), [Vincent Y @USA](https://unsplash.com/photos/a-colorful-bowl-of-roasted-vegetables-and-greens-1TdDyl5n5go).
