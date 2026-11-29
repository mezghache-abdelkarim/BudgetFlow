#!/bin/sh
set -eu
# Schema changes run in the dedicated migration service, never via db push.
exec "$@"
