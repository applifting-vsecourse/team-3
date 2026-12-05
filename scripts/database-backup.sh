#!/usr/bin/env bash
set -euo pipefail

if [[ $# != 2 ]] || [[ $1 != backup && $1 != restore ]]; then
  printf 'Usage: PGDATABASE=database %s {backup|restore} archive.dump\n' "$0" >&2
  exit 2
fi

: "${PGDATABASE:?Set PGDATABASE to the source or restore database}"
archive=$2

if [[ $1 == backup ]]; then
  # fail before a long dump, not at the end of it (review #613)
  if [[ -e $archive ]]; then
    printf 'Backup archive already exists: %s\n' "$archive" >&2
    exit 2
  fi
  umask 077
  temporary_archive=$(mktemp -- "${archive}.tmp.XXXXXX")
  trap 'rm -f -- "$temporary_archive"' EXIT
  pg_dump --no-password --format=custom --file="$temporary_archive"

  # Publish the archive only after a successful dump, without replacing an earlier backup.
  ln -T -- "$temporary_archive" "$archive"
else
  if [[ ! -f $archive ]]; then
    printf 'Backup archive does not exist: %s\n' "$archive" >&2
    exit 2
  fi

  pg_restore --no-password --dbname="$PGDATABASE" --single-transaction \
    --no-owner --no-privileges -- "$archive"
fi
