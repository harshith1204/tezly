# Tezly Studio

Technology studio — software engineering, AI and automation, fintech engineering. Creative services website, client workspace, and project enquiry workflow.

## Run locally

```bash
npm install
npm start
```

Open http://localhost:3000

Sign in at [/login](http://localhost:3000/login) with an administrator email from `studio.config.json`. The default is `admin@tezly.local`. The one-time code appears on the sign-in page. From Operations, create an active project and invite the client email so they can open the workspace.

Live enquiries stay off until `enquiries_enabled`, `business_identity`, `privacy_email`, and `retention_notice` are filled in `studio.config.json`. Restart after changing that file.

This server is meant to run locally. Sign-in codes are shown in the browser because email delivery is not configured.
