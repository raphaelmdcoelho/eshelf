# EShelf

## How to run

Requires Node.js.

```bash
npm install       # install dependencies
npm run dev       # start dev server (http://localhost:5173)
npm run server    # start the notes API on http://localhost:3001 (SQLite file in data/)
npm run build     # production build into dist/
npm run preview   # serve the production build locally
npm run lint      # lint with oxlint
```

Or with Docker: `docker compose up` (web on :5173, API on :3001).

# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and Oxlint's TypeScript related rules in your project.

## Sign-in with Garmr

Every `/api/*` route needs a session; people sign in through [Garmr](https://github.com/raphaelmdcoelho/garmr) (OpenID Connect, code flow with PKCE). Each person sees only what they own.

Register EShelf as a Client App in Garmr (redirect URL `<PUBLIC_URL>/api/auth/callback`), give the people who may use it Access to it, then put this in `/opt/eshelf/.env` on the VPS (read by the `api` service, never committed):

```sh
PUBLIC_URL=https://eshelf.rabb.com.br
OIDC_ISSUER=https://auth.rabb.com.br/oidc
OIDC_CLIENT_ID=...
OIDC_CLIENT_SECRET=...
OWNER_EMAIL=you@example.com   # rows from before accounts go to this person's first sign-in
```

Without these settings sign-in answers 503 and nobody gets in. `npm test` runs the API tests (isolation between people, sessions, ownership of old data).
