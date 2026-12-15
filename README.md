# Daily Meal · 今晚吃什麼

Daily Meal suggests dinner from dishes your household already cooks. It remembers what you liked and when you last ate it, and warns you when two dishes need the same wok.

[繁體中文](README.zh-TW.md) · [View the case study](https://shawnchiao.netlify.app/daily-meal) · [Run locally](#run-locally) · [Host your own copy](#host-your-own-copy) · [Tests](#tests)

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

After [starting your local copy](#run-locally), try the following in two browser profiles.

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

The repository includes the app, database migrations and sample screenshots. The local setup below uses Supabase on your computer for accounts, data and photos. You do not need access to the developer’s accounts, household or hosted project.

Use **Node.js 24.14 or later** and a running Docker engine. Run these commands from a fresh checkout in a shell without exported app settings.

```sh
npm ci
npm run setup:local
npm run dev
```

Open [localhost:3000](http://localhost:3000), sign up with a test address, choose **建立家庭** and add a few dishes. The [setup script](scripts/setup-local.mjs) starts [local Supabase](https://supabase.com/docs/guides/local-development), uses the CLI’s loopback URL and keys, and creates a Git-ignored `.env.local` with `AI_MOCK=1`. AI responses are simulated and require no paid API key. The script leaves existing files untouched. Run `npx supabase stop` when finished and `npx supabase start` to resume.

<details>
<summary>Manual setup and optional AI features</summary>

Run `npx supabase start`. If you have no local settings, copy [.env.example](.env.example) to `.env.local` and use `npx supabase status` to find the local values. Keep the CLI output private.

| App variable | Value from your own project |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | API URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Publishable key or anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Secret key or service role key, server only |

To enable real AI requests, supply your own `OPENROUTER_API_KEY`, check the model names and set `AI_MOCK=0`. Calls can incur charges. The dinner picker works without AI.

</details>

## Host your own copy

1. Create a **new Supabase project** and a separate hosting project. With the CLI installed by `npm ci`, run `npx supabase login` and `npx supabase link --project-ref YOUR_PROJECT_REF`. Verify the selected project before applying [migrations](supabase/migrations/).
2. Preview with `npx supabase db push --linked --dry-run`, then run `npx supabase db push --linked` on the intended empty project. See the [migration guide](https://supabase.com/docs/guides/deployment/database-migrations).
3. In your [hosting environment](https://vercel.com/docs/environment-variables), set the three Supabase variables above using that project's values. Start with `AI_MOCK=1`. Keep admin keys server-side and out of Git. Use an isolated project for previews and tests.
4. Deploy, create your own household and invite its members. **The Supabase project determines which data you use.** Two websites connected to the same project share a backend. Accounts and invitations stay within that project.

Sign-up currently creates an account without email verification. Anyone who can reach an unrestricted deployment can register. Before opening it to the public, review sign-up access, email verification, abuse controls and AI costs. Signed-in users change their own password in **設定**. For account recovery, configure [Supabase's password recovery flow](https://supabase.com/docs/guides/auth/passwords) for your own project. No administrator utility is required to run the app.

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
