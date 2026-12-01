# The backup container (WP7.2; docs/OPERATIONS.md §9): PostgreSQL 17 client tools (pg_dump / pg_restore, the same major
# version as the database container or newer), age (encryption to a public key), rclone (copy off the server), jq.
# Built by deploy/update.sh and deploy/setup.sh (docker compose build). Nothing secret is in the image: every setting
# comes from deploy/.env at run time.
FROM postgres:17-bookworm
RUN apt-get update \
 && apt-get install -y --no-install-recommends age rclone jq curl ca-certificates \
 && rm -rf /var/lib/apt/lists/*
COPY lib.sh backup.sh restore-from-backup.sh scheduler.sh /backup/
RUN chmod 755 /backup/*.sh
ENV PATH="/backup:${PATH}"
WORKDIR /backup
CMD ["/backup/scheduler.sh"]
