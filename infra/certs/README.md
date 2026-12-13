Put the school's TLS certificate here as `cert.pem` (full chain) and `key.pem`, then set
`TLS_MODE="/etc/caddy/certs/cert.pem /etc/caddy/certs/key.pem"` in `infra/.env`.
These files are never committed (see .gitignore).
