fx_version 'cerulean'
game 'gta5'
name 'athlon_ecu'
author 'Athlon ECU Community'
description 'Gerenciamento virtual de motocicletas, mapas e telemetria'
version '1.0.0'
node_version '22'
dependency '/onesync'
client_script 'dist/client.js'
server_script 'dist/server.js'
ui_page 'web/dist/index.html'
files {
    'web/dist/index.html',
    'web/dist/assets/*',
    'web/dist/audio/*',
    'config/*.json',
    'locales/*.json'
}
