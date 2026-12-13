# Installing TimeLAB on a server

For the school's IT team and the TimeLAB lead (D1-M1-02). It takes under an hour. Data stays on
the school's own server: no cloud service is involved.

## 1. What the school provides

- A server or VM with **Ubuntu Server 24.04 LTS**: 2 vCPU, 4 GB RAM, 40 GB disk (SSD).
- A name for it on the school network, e.g. `timelab.ensiasd.ac.ma`, and a **TLS certificate**
  for that name (full chain plus private key, PEM).
- A **mail relay account** (SMTP over TLS, port 587 or 465) to send invitations and notices.
- A **backup location** other than the server's own disk (a network share or a second disk).
- One school contact who keeps the offline backup key with the TimeLAB lead (step 6).

## 2. Harden the server

Run as an administrator on the fresh server:

```bash
sudo adduser --disabled-password timelab && sudo usermod -aG sudo timelab
# SSH: keys only, no root login
sudo sed -i -e 's/^#\?PasswordAuthentication.*/PasswordAuthentication no/' \
  -e 's/^#\?PermitRootLogin.*/PermitRootLogin no/' /etc/ssh/sshd_config && sudo systemctl reload ssh
# Firewall: HTTPS for users, HTTP only to redirect, SSH only from the admin network
sudo ufw default deny incoming && sudo ufw default allow outgoing
sudo ufw allow 443/tcp && sudo ufw allow 80/tcp
sudo ufw allow from <admin-network>/24 to any port 22 proto tcp
sudo ufw enable
# Security updates, brute-force protection, time sync
sudo apt-get update && sudo apt-get install -y unattended-upgrades fail2ban chrony age git
sudo dpkg-reconfigure -plow unattended-upgrades
```

Use full-disk encryption if the hypervisor offers it.

## 3. Install Docker Engine

Follow Docker's official guide for Ubuntu (docs.docker.com → Engine → Install → Ubuntu): it adds
Docker's apt repository and installs `docker-ce` with the `docker-compose-plugin`. Then:

```bash
sudo usermod -aG docker timelab   # log out and back in
docker compose version
```

Note: members of the `docker` group can control every container. Keep that group to the
deploy user.

## 4. Get TimeLAB and install it

```bash
sudo mkdir -p /opt/timelab && sudo chown timelab: /opt/timelab
git clone https://github.com/desagencydes-rgb/TimeLAB-showcase.git /opt/timelab
cd /opt/timelab && git checkout v1.0.2     # a release tag, never a work branch
cd infra && ./install.sh
```

`install.sh` asks for the Direction's email and the address users will type. It writes
`infra/.env` with random secrets (only the deploy user can read it), builds the images, and
waits until every service is healthy. The database starts **empty**: settings, the time grid,
approval policies and professor types, plus the Direction account with a single-use invitation.

Then edit `infra/.env` for the school:

| Setting                                                         | At the school                                                                           |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `BIND_ADDRESS`                                                  | the server's LAN address (or `0.0.0.0`)                                                 |
| `TLS_MODE`                                                      | `/etc/caddy/certs/cert.pem /etc/caddy/certs/key.pem`, with both files in `infra/certs/` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | the relay account                                                                       |
| `AGE_RECIPIENT`, `BACKUP_DIR`, `BACKUP_COPY_DIR`                | step 6                                                                                  |

Apply the changes with `docker compose up -d --wait`.

## 5. First sign-in

The Direction opens the invitation link (emailed, or printed by `install.sh` when no relay is
set), chooses a password, then sets up **two-factor sign-in** with an authenticator app
(Google Authenticator, Microsoft Authenticator, Aegis…) and stores the 10 recovery codes. The
welcome checklist then guides the school through its set-up: semester, filières, rooms,
professors, coordinators.

## 6. Backups

1. On a computer that is **not** the server, make the backup key pair:
   `age-keygen -o timelab-backup-key.txt`. Keep this file offline, in two places: the TimeLAB
   lead and the school contact. Never put it on the server.
2. Put its public key (`age-keygen -y timelab-backup-key.txt`, starts with `age1`) in
   `AGE_RECIPIENT`, and set `BACKUP_DIR` and `BACKUP_COPY_DIR` (the second location).
3. Keep an offline copy of `infra/.env` next to the key. It holds `MFA_ENCRYPTION_KEY`, without
   which a restored database cannot check two-factor codes.
4. Schedule the nightly backup (`crontab -e` as the deploy user):

   ```
   0 2 * * * /opt/timelab/infra/backup.sh >> /home/timelab/backup.log 2>&1
   ```

   It keeps 7 daily and 4 weekly encrypted dumps in each location.

5. Practise a restore once a term, on a copy of the server if possible:
   `./restore.sh <file.dump.age> <path/to/timelab-backup-key.txt>`.

## 7. Everyday operations

| Task                          | Command (in `/opt/timelab/infra`)                                                                                              |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Health of each service        | `docker compose ps`                                                                                                            |
| Logs                          | `docker compose logs --tail 200 app`                                                                                           |
| Update to a new release       | `git fetch --tags && git checkout vX.Y.Z && docker compose up -d --build --wait`                                               |
| Roll back                     | the same with the previous tag (migrations only ever add; restore a backup if needed)                                          |
| Direction account status      | `docker compose run --rm migrate tsx scripts/direction.ts status`                                                              |
| New Direction invitation      | `docker compose run --rm migrate tsx scripts/direction.ts invite`                                                              |
| Lost phone and recovery codes | `docker compose run --rm migrate tsx scripts/direction.ts reset-2fa --email <e> --confirm` (check the person's identity first) |

## What is hardened

- Only Caddy publishes ports (80, 443). Postgres has no host port and sits on an internal
  network.
- Every container runs with a read-only root filesystem, `no-new-privileges` and all
  capabilities dropped (Postgres and Caddy get back only what they need). It also has memory
  and CPU limits.
- The app runs as a non-root user and cannot modify its own code.
- The app connects to the database as `timelab_app`, which owns nothing. It cannot change the
  schema, and cannot change or delete audit entries. Migrations run as the owner, in the
  one-shot `migrate` service.
- Base images are pinned by digest, and CI scans the images with Trivy.
- The app refuses to start with the development login on, or with a weak or missing secret.
- No demo data: `--demo` is refused on a database that holds real accounts, and `install.sh`
  never runs it.
