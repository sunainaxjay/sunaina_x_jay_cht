# Two of Us — setup guide

This is a React + Vite + Supabase starter for a private two-player Truth & Dare and chat site.

## Included
- Custom Truth and Dare prompts written by either player
- Shared prompt history visible to both players
- Text answers and recorded voice answers
- Skip any prompt with no score deduction or penalty
- Live text chat
- Mobile-first responsive layout
- Keyboard-operable controls, visible focus indicators, semantic labels, and Enter-to-send forms

## Important status
This is source code, not a deployed or security-audited service. You must connect Supabase and deploy it. The included SQL policies are explicitly prototype-level and are NOT suitable for a public production app: anyone with the project URL and anon key can potentially read or modify data. Use only with a private test room until you add real authentication and room-membership-based RLS.

## 1. Create the Supabase backend
1. Create a Supabase project.
2. Open SQL Editor and run `supabase/schema.sql`.
3. In Table Editor, insert one row into `rooms` with a private code, for example `JAY-SUNAINA`. Use a random, hard-to-guess code instead of a public name for real use.
4. In Storage, create a bucket named `voice-answers`. For this prototype, enable public read and allow uploads for anon users. This makes audio accessible to anyone who obtains its URL; do not upload sensitive recordings.
5. In Project Settings → API, copy the Project URL and anon/public key. Never use the service-role key in frontend code.

## 2. Configure the website
1. In the project root, copy `.env.example` to `.env`.
2. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
3. Install dependencies with `npm install`.
4. Run locally with `npm run dev`, or build with `npm run build`.

## 3. Deploy using GitHub + Vercel from Android
1. Extract this ZIP on your phone.
2. Create a GitHub repository and upload the project files (GitHub mobile browser may be easier in desktop mode; uploading a ZIP directly does not automatically create the correct source tree).
3. In Vercel, import that GitHub repository.
4. Add environment variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Vercel project settings.
5. Deploy. Share the resulting HTTPS URL and the same room code with your partner.

## 4. Keyboard and accessibility
- Tab / Shift+Tab moves between interactive controls.
- Enter submits forms; Space activates focused buttons.
- Text fields and chat use the normal device keyboard.
- Focus outlines are visible. On phones, use the normal on-screen keyboard.
- This starter does not define custom keyboard shortcuts; it uses standard browser keyboard interaction.

## 5. Voice answers
Recording requires HTTPS (Vercel provides it), browser microphone permission, and a browser supporting MediaRecorder. On iPhone/Safari or some Android browsers, recording formats can differ. Test on both devices. Audio files in this prototype use a public storage URL.

## 6. Before sharing beyond a private test
Implement Supabase Auth (or another trusted identity provider), verify room codes server-side, and replace the prototype RLS policies with policies that only allow authenticated room members to access their room. Add rate limits, moderation/report controls, and private storage with signed URLs. Do not treat a display name or room code as secure authentication.
