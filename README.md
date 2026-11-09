# ATHLON ECU · FiveM

Resource independente de framework para **gerenciamento virtual de motocicletas**. TypeScript no cliente e servidor CitizenFX; React, TypeScript, Tailwind, Lucide e Recharts na NUI. Implementação original, sem código, imagens ou identidade visual da fabricante. Não é software para programar uma ECU física.

Há mapas RPM × TPS interpolados, curva de torque por modelo, três cortes com histerese, Two Step, largada progressiva, Quickshifter, estouros de desaceleração, malha fechada, marcha lenta, datalogger, biblioteca de mapas e antifurto persistente por veículo. A calibração só é aplicada após confirmação do servidor.

**Estado de validação:** testes automatizados, compilação e inspeção do navegador são registrados em [docs/VALIDATION.md](docs/VALIDATION.md). A homologação em FiveM/GTA, MySQL e com dois jogadores ainda precisa ser executada no servidor de destino. Não trate compilação como validação da física em jogo.

## Instalação

1. Use um FXServer recente com OneSync e suporte a `node_version '22'`.
2. Compile ou extraia `release/athlon_ecu.zip` dentro de `resources`. A pasta final deve se chamar **athlon_ecu**, contendo `fxmanifest.lua` diretamente.
3. Ajuste `config/config.json` e `config/vehicles.json`.
4. Mantenha `data/` gravável e faça backup dele quando utilizar o armazenamento embutido.
5. Adicione `ensure athlon_ecu` ao `server.cfg`. Se escolher MySQL, inicie `oxmysql` antes.
6. Vincule cada entidade à identidade persistente real da garagem usando os exports de servidor abaixo. Sem vínculo confiável, a ECU recusa o acesso.

Não são necessárias dependências Node no servidor quando se usa o pacote compilado. Não há dependência obrigatória de framework, ox_lib ou oxmysql.

## Desenvolvimento e compilação

Requer Node.js 22+ e npm. No Windows/PowerShell, utilize `npm.cmd` se a política de execução bloquear `npm.ps1`.

```powershell
npm.cmd ci
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd run package
```

`build:runtime` gera `dist/client.js` (IIFE sem APIs de Node/DOM) e `dist/server.js` (CitizenFX Node 22). `build` também gera `web/dist`. `package` empacota os builds existentes, configurações, schema e documentação em `release/athlon_ecu.zip`, sem `node_modules`, credenciais ou dados de jogadores.

```powershell
npm.cmd run build:runtime
npm.cmd run build --workspace web
npm.cmd run dev
```

O Vite serve a interface local na porta 5178. A visualização no navegador indica claramente que está desconectada; a demonstração de telemetria precisa ser acionada explicitamente. Esses dados não são usados no FiveM nem enviados ao servidor.

## Configuração

| Campo | Padrão | Finalidade |
|---|---|---|
| `command` / `key` | `athlon` / `F7` | Comando e tecla inicial de abertura |
| `physicsMs` | 20 | Cálculo de simulação, separado da native de torque por frame |
| `telemetryMs` | 100 | Intervalo mínimo de mensagens NUI com painel aberto |
| `detectionMs` | 500 | Verificação de moto/piloto |
| `sampleHz` / `maxSamples` | 10 / 6000 | Até dez minutos por gravação na configuração padrão |
| `maxSessions` / `maxMaps` | 30 / 50 | Limites por veículo e por criador |
| `allowGeneric` | false | Permite perfil conservador para modelos não cadastrados |
| `persistence` | `json` | Banco documental embutido; alternativa `oxmysql` |
| `framework` | `standalone` | Também `qbcore`, `qbox`, `esx` e `custom` |
| `requireAce` | false | Exige ACE de calibração além da propriedade/autorização |
| `configureAce` / `adminAce` | `athlon.configure` / `athlon.admin` | Permissões ACE |

Configurações inválidas são recusadas. Alterações em JSON exigem reiniciar o resource. O cadastro de modelos e a configuração operacional são lidos do resource em execução; mudanças em `config/defaults.json` exigem recompilação, pois definem os valores originais compartilhados com a NUI.

```cfg
set onesync on
add_ace group.admin athlon.admin allow
# Necessário se requireAce = true:
add_ace group.mechanic athlon.configure allow
ensure athlon_ecu
```

O ACE administrativo permite cadastrar veículos; a edição continua exigindo a propriedade ou autorização explícita. Não há autoatribuição de propriedade ao motorista.

## Banco de dados

O padrão `json` é um **banco documental embutido em disco**, em `data/ecu.json`: não usa KVP como persistência, grava em fila, sincroniza o arquivo temporário e troca o arquivo após sucesso. Falhas de gravação não alteram o cache confirmado. É indicado para instalações pequenas, pois mantém o snapshot documental em memória e regrava o arquivo em cada alteração. Não execute duas instâncias escrevendo no mesmo arquivo.

Para MySQL/MariaDB:

1. Importe [database/schema.sql](database/schema.sql), que cria documentos separados para veículos/configuração/antifurto, mapas e sessões.
2. Configure o oxmysql com a conexão do seu servidor e execute `ensure oxmysql` antes da ECU.
3. Defina `persistence: "oxmysql"` em `config/config.json`.

Os saves SQL são transacionais e só gravam documentos alterados. A consulta de sessões ocorre sob demanda. Não há SQL por frame. Nunca coloque credenciais de banco no frontend. Não existe migração automática entre os adaptadores: faça backup e uma migração controlada ao mudar de armazenamento.

## Propriedade e integração com garagem

O vínculo de entidade é temporário; o registro/configuração/bloqueio é persistente. A garagem deve chamar o export **no servidor**, após criar a moto, com os dados reais de seu banco:

```js
await exports.athlon_ecu.registerVehicle(netId, `garage:${databaseVehicle.id}`, ownerLicense);
// Ao guardar:
exports.athlon_ecu.unregisterVehicle(netId);
// Ao transferir a propriedade:
await exports.athlon_ecu.transferVehicle(`garage:${databaseVehicle.id}`, newOwnerLicense);
// Após transferir, registre novamente a entidade com o novo dono.
```

Não encaminhe parâmetros arbitrários de um evento de cliente a esses exports. Reaplique os vínculos das motos existentes quando `athlon_ecu` reiniciar. A ausência de autoidentificação por placa é intencional: uma placa alterada pelo cliente não deve conceder acesso a outro cadastro.

QBCore, Qbox e ESX possuem adaptadores opcionais de identidade e consulta de propriedade. Selecione o framework e chame `registerFrameworkVehicle(netId, ownerSource)` a partir da garagem servidor. Os esquemas padrão de `player_vehicles`/`owned_vehicles` são descritos em [server/INTEGRATION.md](server/INTEGRATION.md). Consultas desses adaptadores exigem oxmysql, mesmo se os dados da ECU estiverem no banco JSON. Para schemas próprios, use o export confiável `registerVehicle` e adapte a identidade do servidor.

Para experimentar com uma moto GTA padrão, sente na **Bati 801**, conceda o ACE administrativo e execute `/ecuregister teste:1`. O comando não é aberto a jogadores comuns. Os modelos CG/Bros/XRE/CRF dependem dos seus respectivos veículos adicionais; o resource não inclui modelos 3D de motos.

## Cadastro de motocicletas

Adicione um objeto a `config/vehicles.json`, sem alterar o motor central. Copie um perfil próximo e ajuste:

- `model` (spawn name) ou `hash`, `name`, `displacement` e `gears`;
- `minRpm`, `maxRpm`, `idleRpm`, `stockLimiter` e `stockTopSpeed` (km/h virtual);
- `stockPower` em **cv**, `stockTorque` em **N·m** e `torqueCurve`: pares `[RPM, fraçãoDoTorque]` em ordem crescente;
- `features`: compatibilidade individual com Two Step, Launch, Quickshifter, Pops e Closed Loop;
- `handling.driveForceScale`/`inertiaScale`, fatores conservadores entre 0,9 e 1,1 relativos ao handling capturado;
- `exhaust`: `single`, `trail` ou `sport`.

Os números fornecidos são **perfis virtuais de jogo**, não fichas técnicas homologadas de veículos reais. CG, Bros, XRE, CRF e Bati têm curvas, limites e parâmetros independentes. Motocicletas desconhecidas são recusadas por padrão; `allowGeneric` habilita um perfil sem os módulos de largada/quickshift/pops. Desligar a ECU na NUI restaura os overrides; o antifurto permanece independente.

## Uso da interface

- **Painel:** RPM virtual normalizado, TPS de demanda, velocidade do jogo, marcha observada e grandezas simuladas explicitamente identificadas.
- **Combustível / Ignição:** edição de célula, linha, coluna e arraste, vista de calor e superfície 3D rotacionável. A diferença entre mapas pode ser comparada. As grades usam `[índice TPS][índice RPM]`, com interpolação bilinear.
- **Módulos:** três tipos de corte, histerese, condição/permanência de Two Step, rampa de largada, tempo/limites do Quickshifter, Pops, lambda/correção e lenta. Salve para aplicar; não há aplicação de rascunhos sem confirmação do servidor.
- **Biblioteca:** criar, salvar, carregar, duplicar, renomear, compartilhar, excluir, pesquisar e comparar calibrações. O servidor recusa modelos incompatíveis e edição de mapas de outro criador.
- **Datalogger:** iniciar, pausar, retomar, encerrar, salvar, consultar, comparar e exportar CSV. O registro continua com o painel fechado. Trocar de moto encerra a captura e mantém um buffer local limitado por veículo até o resource parar. Salve antes de desconectar; buffers não salvos não são persistência.
- **Antifurto:** estado individual persistente, proprietário pode armar/desarmar e alternar autorizações por identificador. Autorizados podem configurar e desbloquear; somente o dono pode armar. O servidor sempre valida a operação.

F7 é a tecla inicial; remapeie em **Configurações do FiveM → Teclado → FiveM**. `/athlon` abre/fecha e ESC fecha, liberando o foco. `/ecuquickshift` (LSHIFT padrão) aciona apenas o corte manual quando habilitado no mapa; não força a marcha do GTA.

## Mecânica e limites da simulação

`EngineSimulation` é independente de natives e testável. Combustível e ignição alteram a eficiência da curva por RPM; malha fechada corrige combustível gradualmente; cortes, rampa de largada e Quickshifter modulam o torque. A potência exibida é `N·m × RPM / 9549,296586`, em **kW**, com teto virtual. O GTA aplica o acelerador sobre seu torque físico, portanto o multiplicador não aplica TPS uma segunda vez.

Não há mudança direta de velocidade, teleporte, nem incremento acumulativo de handling. O cliente que controla a moto aplica `SetVehicleCheatPowerIncrease` por frame e fatores conservadores relativos ao snapshot. Na saída, troca, desligamento, perda de controle ou parada do resource, os overrides locais são restaurados enquanto a entidade existir.

GTA V não oferece sensores reais de lambda, avanço, pressão, temperatura de cabeçote ou torque de bancada. Lambda, combustível, avanço, carga, temperatura, potência e torque são modelos virtuais; pressão atmosférica é uma referência fixa de 101,325 kPa. TPS é demanda dos controles/offset, RPM é uma conversão do valor normalizado do jogo. A native de RPM apenas auxilia lenta/Two Step/corte; não substitui o modelo de torque.

O Quickshifter detecta a subida **após a marcha observada mudar**; o GTA não fornece o sensor antecipado de uma ECU física. O acionamento manual oferece um corte compatível para modelos com detecção inadequada. Não altera a transmissão. A largada progressiva é armada pela liberação válida do Two Step.

Pops só ocorrem na desaceleração e faixa configurada. Os três efeitos WAV são originais, licenciados em CC0 ([licença](LICENSE_AUDIO.md)); há síntese procedural de fallback. A reprodução é local ao piloto, sem áudio espacial para outros jogadores. O navegador pode exigir uma interação inicial com o painel para liberar áudio. A simulação não afirma reproduzir o som real de um escapamento específico.

Física client-side não constitui proteção contra um cliente adulterado. O servidor protege a propriedade e os dados persistidos, limita entradas, serializa gravações, usa revisões e limita eventos. Telemetria do cliente nunca autoriza operações. Compatibilidade com outros scripts que também escrevem handling/torque precisa ser homologada; evite dois controladores concorrentes na mesma entidade.

## Organização

`shared/`: contratos, configurações, interpolação e validação. `client/ecu/`: controladores puros. `client/vehicle/`: detecção, lifecycle, snapshot e aplicação física. `client/nui/`: foco, callbacks e RPC. `server/services/`: propriedade, mapas, ECU e antifurto. `server/repositories/`: armazenamento documental e SQL. `web/src/`: páginas/componentes/hooks/serviços. `tests/`: simulação, autorização, persistência e lifecycle.

As assinaturas/lados das natives consultadas estão em [docs/NATIVES.md](docs/NATIVES.md). `node scripts/audit-natives.mjs` atualiza a referência a partir dos dumps oficiais. As referências conceituais foram o [M250-X](https://athlonracing.com.br/products/modulo-m250-x) e as [perguntas frequentes](https://athlonracing.com.br/pages/perguntas-frequentes); o projeto não representa afiliação à fabricante.

## Solução de problemas

| Sintoma | Verificação |
|---|---|
| “Veículo não vinculado à garagem” | Execute o vínculo confiável após spawn/restart; não basta ter uma placa |
| Sem permissão | Dono/autorização, identidade do personagem e ACE quando habilitado |
| NUI não aparece | Confirme `web/dist/index.html`, `dist/*.js`, nome da pasta e console F8 |
| Cursor preso | ESC ou `/athlon`; o stop do resource também libera o foco |
| Áudio bloqueado | Interaja com o painel e confira Pops/volume/condição de overrun |
| Dados zerados na prévia | Prévia desconectada não representa uma moto; acione a demonstração explicitamente |
| Motor não funciona | Verifique bloqueio persistido, saúde/estado do motor e calibração |
| Mapa rejeitado | Confira compatibilidade, eixos ordenados, limites e revisão atual |
| Save conflitou | Reabra para receber a revisão atual antes de editar novamente |
| Banco não inicia | Confira permissões de `data/`, JSON válido ou schema/oxmysql; restaure backup em vez de apagar dados |
| Telemetria sem novos saves | Confira limites de amostras/sessões e aguarde o transporte latente |
| Comportamento diferente no GTA | Execute [roteiro de homologação](docs/VALIDATION.md) para o modelo/handling do seu servidor |

## Testes

Execute `npm.cmd test` e `npm.cmd run typecheck`, depois o build. Os testes verificam interpolação, torque/potência, módulos, validação, autorização, antifurto, rollback/restart, concorrência, isolamento de entidade e respostas atrasadas. O roteiro em jogo cobre os critérios que dependem do FXServer, CEF, GTA e dois jogadores. Não foram inseridos marcadores TODO ou botões decorativos para simular módulos ausentes.
