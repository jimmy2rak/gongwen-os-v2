#!/bin/sh
set -eu

# Self-contained app: no external runtime packages.
# Copy every runtime file into the output directory dist/.
mkdir -p dist
for f in server.js store.js md.js views.js package.json run.sh; do
  cp "$f" dist/
done
cp -R public dist/public
chmod 755 dist/run.sh
echo "build complete: dist/"
