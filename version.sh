#!/bin/sh
# Cambia la versión de todos los archivos para que ningún navegador mezcle código viejo con nuevo.
# Uso, antes de publicar: sh version.sh
cd "$(dirname "$0")" || exit 1
v=$(date +%y%m%d%H%M)
sed -i -E "s#(from '\./[a-z]+\.js)(\?v=[0-9]+)?'#\1?v=$v'#" js/*.js
sed -i -E "s#((src|href)=\"(js|css|vendor)/[a-z.]+\.(js|css))(\?v=[0-9]+)?\"#\1?v=$v\"#" index.html control.html
echo "$v"
