#!/bin/sh
# Prepara la cartella dist/ con SOLO i file che il sito usa davvero.
# È questa cartella che va online (Cloudflare Pages: build command "sh tools/build-site.sh",
# output directory "dist"). Sorgenti .ai/.psd, PDF di lavoro, archive/, docs/, tools/ restano fuori.
set -e
cd "$(dirname "$0")/.."

rm -rf dist
mkdir -p dist

cp index.html favicon.svg dist/
cp -R css js assets Musica dist/

# Unico file della cartella Progetti linkato dal sito (download in js/projects.js)
mkdir -p "dist/Progetti/Graphic Design/La Fanciulla del West"
cp "Progetti/Graphic Design/La Fanciulla del West/Presentazione_JacopoFebi_LaFanciullaDelWest.pdf" \
   "dist/Progetti/Graphic Design/La Fanciulla del West/"

# Niente file di sistema macOS online
find dist -name '.DS_Store' -delete

echo "dist/ pronta: $(du -sh dist | cut -f1)"
