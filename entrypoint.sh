#!/bin/sh
set -e

echo "🔄 Running database migrations..."
bun dist/db/migrate.js

echo "🚀 Starting server..."
exec bun dist/server.js
