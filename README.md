# Speedwagon VIN Generator

A trailer VIN request, approval, certificate, and production tag workflow for
Speedwagon Industries.

## Current demo features

- employee, manager, and administrator demo roles
- batch VIN requests for trailer models 5510, 6010, 6012, and 7014
- manager approval, return, and rejection workflow
- VIN generation after approval
- printable VIN tags and duplex certificate packets
- browser-local demo records

The current demo stores records in the browser. Production authentication,
shared records, email notifications, and durable audit history will be added as
backend features.

## Local development

Requires Node.js 22 or newer.

```bash
npm ci
npm run dev
```

## Validation

```bash
npm run typecheck
npm run build
```

## Cloudflare Workers deployment

The repository is configured as a React single-page application served through
Cloudflare Workers Static Assets.

```bash
npm run deploy
```

For automatic deployments, connect this GitHub repository in Cloudflare under
Workers & Pages > Create > Import a repository. Use:

- Production branch: `main`
- Build command: `npm run build`
- Deploy command: `npx wrangler deploy`

After the Workers deployment is verified, attach `vin.codyjohnson.dev` as its
custom domain before removing the domain from the previous host.
