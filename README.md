# Modulus CRM

Admissions CRM for Modulus campuses (Kukatpally first). Next.js 16, Tailwind 4, shadcn/ui, React Bits, Supabase.

## Run it locally (demo data)

Needs Node 20+ and Docker.

```bash
npm install
npx supabase start          # local Postgres + Auth in Docker
cp .env.example .env.local  # paste the local URL and keys printed by `supabase start`
npm run seed:demo           # demo staff + 7 enquiries
npm run dev                 # http://localhost:3000
```

Demo logins (password `Modulus@2027`): admin@, director@, ch@ (Center Head), ac1@ and ac2@ (counselors),
fo@ (front office + telecaller), tc1@ (telecaller), edp@ — all `@modulus.demo`.

Public website enquiry form: `/enquire` (add `?src=instagram` to tag the source).

## Database

All schema lives in `supabase/migrations`. Every write goes through SECURITY DEFINER functions;
row-level security limits reads by campus and role. Follow-ups, counseling, notes and outcomes are permanent
(corrections are added as new notes). A daily job at 8 PM IST raises no-response and no-decision flags.

To set up a fresh cloud project, run the five migration files in order in the Supabase SQL editor
(or `npx supabase link` + `npx supabase db push`).
