# Deploy

`.github/workflows/ci.yml`: every push/PR to `dev` or `main` runs `bun run typecheck`. A push (not a PR) that
passes then deploys over Tailscale + SSH:

| Branch | Environment | Server dir | Compose project | Web port |
|---|---|---|---|---|
| `main` | production | `~/coe-ctf` | `coe-ctf` | 3004 |
| `dev` | staging | `~/coe-ctf-staging` | `coe-ctf-staging` | 3005 |

App secrets never go through GitHub: each server dir keeps its own `.env.prod`
(copy the keys from `.env.example` section below). The deploy fails if it is missing.

## One-time setup

**GitHub** (Settings > Environments > create `production` and `staging`; same secrets in both, or repo-level):

- `TS_OAUTH_CLIENT_ID`, `TS_OAUTH_SECRET`: Tailscale OAuth client (Settings > OAuth clients) with scope
  `auth_keys` write and tag `tag:ci`.
- `DEPLOY_HOST`: `100.127.39.81`. `DEPLOY_USER`: `bosoji`.
- `DEPLOY_SSH_KEY`: private key whose public half is in the server's `~/.ssh/authorized_keys`
  (`ssh-keygen -t ed25519 -f deploy_key -N ""`).
- `DEPLOY_KNOWN_HOSTS`: output of `ssh-keyscan -t ed25519 100.127.39.81`.
- Optional: environment protection rules (required reviewers) on `production`.

**Tailscale ACL**: add `"tagOwners": {"tag:ci": ["autogroup:admin"]}` and a rule letting `tag:ci` reach
the server on port 22.

**Server, production**: already running in `~/coe-ctf` with `.env.prod`.

**Server, staging** (needs its own hostnames and tunnel; until then the `dev` deploy fails at the
`.env.prod` check on purpose):

```sh
mkdir -p ~/coe-ctf-staging && cd ~/coe-ctf-staging
# copy ~/coe-ctf/.env.prod, then change:
#   APP_HOST, FILES_HOST           staging hostnames
#   CLOUDFLARE_TUNNEL_TOKEN        a second tunnel (web:3000 and s3:8333 hostnames)
#   WEB_PORT=3005  DB_PORT=5443    avoid clashing with production
#   regenerate POSTGRES_PASSWORD, BETTER_AUTH_SECRET, S3_SECRET_KEY, SEED_ADMIN_PASSWORD
```

## Changing the production domain

Edit `APP_HOST` and `FILES_HOST` in `~/coe-ctf/.env.prod`, point the tunnel hostnames at the new names,
then re-run the `main` workflow (or `docker compose -p coe-ctf -f docker-compose.prod.yml --env-file .env.prod up -d`).
