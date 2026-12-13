# Apex Dice: Tri-Shop Arena

Two-player tabletop dice combat arena featuring a 3D cricket coin toss, triangular shop die rolls, decimal actions (`1.1`–`4.5`), career K/D & MMR tracking, turn-wise animated Stickman Clash Arena, real-time Firebase online multiplayer rooms, and an Admin Control Panel.

## Project Structure & Assets
- `src/` — TypeScript React source code, game engine, components, and Firebase services
- `src/assets/images/` — Title artwork and duelist emblem images (automatically copied into `dist/src/assets/images/` on build)
- `public/_redirects` & `netlify.toml` — Pre-configured SPA routing and Netlify build settings
- `firestore.rules` & `firebase-applet-config.json` — Deployed Firestore security rules and Firebase client config
- `dist/` — Complete production bundle ready for static hosting or Netlify Drop

---

## Option A: Deploy to Netlify (`netlify.app`) in 1 Minute (Drag & Drop)
1. Run `npm install && npm run build` (already built in `dist/`).
2. Open [https://app.netlify.com/drop](https://app.netlify.com/drop).
3. Drag and drop the **`dist/`** folder onto the page. Your site and all image assets go live immediately.

## Option B: Upload to GitHub & Connect to Netlify
1. Push this entire project folder to a GitHub repository.
2. On Netlify, choose **Add new site → Import an existing project → GitHub** and select your repository.
3. Netlify automatically reads `netlify.toml`:
   - **Build command:** `npm run build`
   - **Publish directory:** `dist`
4. Click **Deploy site**.

---

## Required Firebase Console Step (For Google Sign-In, Admin Panel & Guest Online Rooms on GitHub / Netlify)
When you host the app on **GitHub Pages** (`*.github.io`) or **Netlify** (`*.netlify.app`):
1. Open [Firebase Authentication Settings](https://console.firebase.google.com/project/western-creek-487010-c4/authentication/settings).
2. Under **Authorized domains**, click **Add domain** and enter your live domain (for example `your-site-name.netlify.app` or `username.github.io`).
3. Under **Sign-in method**, ensure **Google** is enabled (and optionally enable **Anonymous** if you want Cloud Guest accounts to create/join online rooms without Google Sign-In).
4. Once live, click **Admin** in the Title menu (next to **Leaderboard**) and sign in with `minecraft132985@gmail.com` to open the full Firebase Admin Control Panel.

---

## Local Development & Verification
```bash
npm install
npm run dev       # Starts Vite on http://localhost:3000
npm run lint      # TypeScript typecheck
npm run build     # Builds production dist/ bundle with all assets
```
