# Integração de propriedade e persistência

O servidor nunca aceita proprietário, placa ou modelo enviados pela NUI. A entidade vem de `netId`, e o servidor verifica o piloto, o tipo `bike`, modelo e routing bucket a cada operação. A identidade vem da licença no standalone/custom, `citizenid` no QBCore/Qbox ou identificador do personagem ESX.

## Garagem própria / standalone

Chame o export **no servidor**, depois de criar/carregar a entidade e definir a placa:

```lua
-- garageVehicleId e ownerLicense devem vir do banco/serviço de garagem.
exports.athlon_ecu:registerVehicle(netId, 'garage:' .. garageVehicleId, ownerLicense, function(ok, err)
    if not ok then print(('Falha ao vincular ECU: %s'):format(err)) end
end)
```

Os exports de registro e transferência são assíncronos. Em integrações JS use `await exports.athlon_ecu.registerVehicle(...)`. Em Lua passe um callback como último argumento; ele recebe `ok` e uma mensagem de erro quando falha. O callback também está disponível em `registerFrameworkVehicle` e `transferVehicle`. Não use eventos de rede para encaminhar valores escolhidos pelo cliente ao export.

Cada spawn e cada reinicialização do resource exigem novo vínculo da entidade. Os documentos permanecem no banco. O vínculo de rede é temporário; **placas copiadas não reanexam automaticamente um cadastro**. Isso evita que um jogador obtenha a ECU de outra moto alterando sua placa. A garagem deve reaplicar vínculos das entidades existentes no evento `onResourceStart` do ECU.

`unregisterVehicle(netId)` encerra o vínculo ao guardar a moto. `transferVehicle(persistentId, newOwnerIdentifier)` transfere o cadastro, apaga autorizações e invalida vínculos existentes. Depois da transferência, registre novamente a entidade com o novo dono. Um cadastro existente recusa proprietário/modelo diferentes; não há auto-claim.

Para teste standalone, dê `athlon.admin` ao administrador e use `/ecuregister garage:123 [idDoProprietário]` sentado na moto. No console: `ecuregister garage:123 idDoProprietário netId`. O comando deriva a identidade do proprietário selecionado; não imprime a licença.

## QBCore / Qbox / ESX

Defina `framework` no JSON. Na garagem **servidor**, após confirmar o spawn, chame:

```js
await exports.athlon_ecu.registerFrameworkVehicle(netId, ownerSource);
```

O adaptador confirma a propriedade via oxmysql: `player_vehicles(id, citizenid, plate)` no QBCore/Qbox, `owned_vehicles(owner, plate)` no ESX. Em instalações com tabelas diferentes, use `framework: custom` e `registerVehicle` com a identidade de licença, ou ajuste o adaptador à identidade do personagem. Os adaptadores não substituem o vínculo confiável de spawn; um cliente não pode chamar esse export diretamente. oxmysql precisa estar iniciado para estas consultas, mesmo quando o armazenamento ECU usa JSON.

## Antifurto e autorização

O estado persistido é canônico no servidor. A state bag `athlon:locked` é somente um espelho de execução: nunca autoriza salvar, assumir propriedade ou desbloquear. O servidor repõe o valor persistido e envia `athlon_ecu:lock` ao piloto a cada 2 segundos. A ECU local aplica o bloqueio; como toda física client-side do FiveM, um cliente adulterado pode ignorar código local. Use os controles de entidade e anticheat do servidor quando apropriado.

`grantAccess` alterna uma autorização: adiciona um identificador ou o remove se já existir. Apenas o proprietário gerencia a lista (máximo de 10). Autorizados podem calibrar e desbloquear; somente o proprietário pode armar o bloqueio. `requireAce: true` exige ainda `athlon.configure`, inclusive para o proprietário. `athlon.admin` permite cadastrar entidades; não permite editar silenciosamente motos alheias.

## Bancos

`persistence: json` usa um banco documental embutido em `data/ecu.json`, com fila única, arquivo temporário, fsync e rename atômico. Faça backup de `data` e mantenha o diretório gravável. Banco inválido bloqueia a inicialização, sem sobrescrever os dados. É adequado a instalações pequenas; o snapshot/cache completo ocupa memória proporcional aos documentos.

`persistence: oxmysql` exige importar `database/schema.sql` e iniciar oxmysql antes do ECU. Três tabelas guardam documentos separados de veículos/configuração/antifurto, mapas da biblioteca e sessões/amostras. Só documentos alterados são gravados, em uma transação InnoDB. O cache carrega apenas metadados de sessões, sem amostras; a consulta de histórico busca uma sessão por vez. Amostras novas saem do cache após o commit. Assim uma alteração de calibração não clona todos os logs em memória. Não existe consulta SQL por frame. A configuração de conexão pertence ao oxmysql/convars do servidor e nunca à NUI. Não troque de adaptador esperando migração automática; exporte os documentos do anterior e importe com backup/teste.

As amostras do Datalogger são declarações do cliente e não servem como prova de velocidade, propriedade ou autorização. Limites de mapas, sessões e amostras vêm do JSON; o servidor impõe os limites e valida os números. A telemetria só é enviada ao salvar uma sessão, não a cada frame.

Fontes verificadas: [runtime JavaScript CitizenFX](https://docs.fivem.net/docs/scripting-manual/runtimes/javascript/), [state bags](https://docs.fivem.net/docs/scripting-manual/networking/state-bags/), [natives servidor](https://github.com/citizenfx/fivem/tree/master/ext/native-decls), [exports oxmysql](https://github.com/overextended/oxmysql/blob/main/src/index.ts).
