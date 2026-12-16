# Hosted RepoPilot

Use this mode for a small trusted beta on one Linux machine. A browser user creates
a username and password, connects two GitHub tokens, chooses a repository and issue,
then confirms the run. The operator supplies the model, pricing and Docker images.
The CLI and local API-key server remain available separately.

## Preview on this computer

With the model settings in the repository's private `.env` and Docker running,
run these commands from the project root.

```sh
./deploy/build
./deploy/preview
```

Open [the workspace](http://127.0.0.1:8000/ui/). The preview also accepts
[localhost](http://localhost:8000/ui/). Each address has its own sign-in cookie. The preview keeps its encryption key in
`~/.config/repopilot/preview.env` and the hosted database in
`~/.cache/repopilot/hosted.db` by default. Keep the key to preserve connections.
The previous `repopilot serve` command still opens the single-user version.

## Install on one host

1. Use a dedicated Linux VM with Git, Python 3.11+ with venv, Node 20+, npm,
   Docker, Caddy and systemd. Give an unprivileged service account named
   `repopilot` access to the project and its Docker daemon. Treat daemon access
   as privileged. Keep unrelated workloads off this machine.
2. Place the checkout in `/opt/repopilot`. As the service account run
   `./deploy/build` there. It installs the locked Python dependencies, builds
   the dashboard and builds the two sandbox images. Keep operator credentials
   out of the checkout.
3. Copy `deploy/hosted.env.example` to `/etc/repopilot.env` with root ownership and
   mode 0600. Set the exact HTTPS origin without a trailing slash, the model ID,
   GMI key and prices in USD per million tokens. Generate a unique encryption
   key with the following command and save it in the environment file. Keep a
   separate backup of the key. Replacing it requires reconnecting GitHub.

   ```sh
   .venv/bin/python -c 'from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())'
   ```

4. Point your domain at the host. Replace the sample hostname in
   `deploy/Caddyfile` and add that site to your Caddy configuration. Allow
   HTTPS and the HTTP redirect, keep port 8000 on loopback. Limit access to
   trusted testers at the reverse proxy or network boundary before enabling
   the site. Anyone who reaches signup can create an account.
5. Install the service from the checkout, then validate and reload Caddy.

   ```sh
   sudo install -m 644 deploy/repopilot.service /etc/systemd/system/repopilot.service
   sudo systemctl daemon-reload
   sudo systemctl enable --now repopilot
   sudo caddy validate --config /etc/caddy/Caddyfile
   sudo systemctl reload caddy
   curl -fsS http://127.0.0.1:8000/account
   curl -fsS http://127.0.0.1:8000/health
   ```

The first response should show hosted mode and no signed-in user. Health checks
configuration and Docker CLI presence. Verify the daemon separately with
`docker info` and the images with `.venv/bin/pytest -m docker`. Before inviting
users, try an issue in a disposable repo, inspect the diff and explicitly approve
one draft PR. GitHub and model calls use real credentials and may cost money.

## Connect GitHub

Select **Create account** at `/ui/`. Create two distinct
[fine-grained tokens](https://github.com/settings/personal-access-tokens/new)
from the same GitHub account for the same selected repositories.

- The read token needs Contents and Issues read access.
- The write token needs Contents and Pull requests read and write access.

Connection checks both identities and repository listing with the read token.
It does not test a write. Repository-specific permission errors can surface
during a run or approval. **Manage tokens** replaces the pair or disconnects it.
Disconnecting removes the saved pair. Revoke the tokens on GitHub to invalidate
them. In-progress runs keep their already loaded credentials.

## Operations and limits

- Run one process. It accepts one active run at a time and returns a busy
  message for concurrent requests. Restarts mark unfinished runs as interrupted.
  Wait for active runs to finish before rolling out a new build.
- Persist and back up `/var/lib/repopilot/repopilot/`, including `hosted.db`
  and working copies required for PR approval. Stop the service for a consistent
  filesystem backup. Monitor disk usage. There is no automatic retention policy.
- `REPOPILOT_RUNS_PER_USER` caps daily runs per account. `MAX_RUNS_PER_DAY` and
  `DAILY_SPEND_CAP` apply across all accounts. Spend is checked before each
  run against recorded costs, so a final run can exceed the threshold.
- Passwords use Argon2id. Sessions expire after seven days. There is no email
  verification, self-service password reset or account deletion yet.
- Relevant repository contents and issue text go to the operator's model
  provider. The dependency installer has network access. Restrict its egress,
  isolate execution from application secrets and other tenants, and review
  retention, abuse protections and private-code handling before public signup.
- To update, stop the service, back up data, update the checkout, run
  `./deploy/build` as the service account and restart the service. Database
  migrations run at startup. Roll back code and the corresponding data together.
