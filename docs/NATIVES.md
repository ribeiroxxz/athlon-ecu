# Contratos de natives verificados

Consulta automática aos dumps oficiais CitizenFX em 2026-11-09. Não comprova comportamento de handling em jogo. A disponibilidade também é verificada pelas definições TypeScript oficiais instaladas.

| Lado usado | Native | Namespace/API set | Assinatura C |
|---|---|---|---|
| client | [PLAYER_PED_ID](https://docs.fivem.net/natives/?_0xD80958FC74E988A6) | PLAYER/GTA V client | `Ped PLAYER_PED_ID()` |
| client | [DOES_ENTITY_EXIST](https://docs.fivem.net/natives/?_0x7239B21A38F536BA) | ENTITY/GTA V client | `BOOL DOES_ENTITY_EXIST(Entity entity)` |
| client | [GET_ENTITY_MODEL](https://docs.fivem.net/natives/?_0x9F47B058362C84B5) | ENTITY/GTA V client | `Hash GET_ENTITY_MODEL(Entity entity)` |
| client | [GET_VEHICLE_CLASS](https://docs.fivem.net/natives/?_0x29439776AAA00A62) | VEHICLE/GTA V client | `int GET_VEHICLE_CLASS(Vehicle vehicle)` |
| client | [GET_HASH_KEY](https://docs.fivem.net/natives/?_0xD24D37CC275948CC) | MISC/GTA V client | `Hash GET_HASH_KEY(char* string)` |
| client | [GET_VEHICLE_PED_IS_IN](https://docs.fivem.net/natives/?_0x9A9112A0FE9A4713) | PED/GTA V client | `Vehicle GET_VEHICLE_PED_IS_IN(Ped ped, BOOL lastVehicle)` |
| client | [GET_PED_IN_VEHICLE_SEAT](https://docs.fivem.net/natives/?_0xBB40DD2270B65366) | VEHICLE/GTA V client | `Ped GET_PED_IN_VEHICLE_SEAT(Vehicle vehicle, int seatIndex)` |
| client | [NETWORK_GET_ENTITY_IS_NETWORKED](https://docs.fivem.net/natives/?_0xC7827959479DCC78) | NETWORK/GTA V client | `BOOL NETWORK_GET_ENTITY_IS_NETWORKED(Entity entity)` |
| client | [NETWORK_GET_NETWORK_ID_FROM_ENTITY](https://docs.fivem.net/natives/?_0xA11700682F3AD45C) | NETWORK/GTA V client | `int NETWORK_GET_NETWORK_ID_FROM_ENTITY(Entity entity)` |
| client | [NETWORK_HAS_CONTROL_OF_ENTITY](https://docs.fivem.net/natives/?_0x01BF60A500E28887) | NETWORK/GTA V client | `BOOL NETWORK_HAS_CONTROL_OF_ENTITY(Entity entity)` |
| client | [GET_VEHICLE_CURRENT_RPM](https://docs.fivem.net/natives/?_0xE7B12B54) | CFX/client | `float GET_VEHICLE_CURRENT_RPM(Vehicle vehicle)` |
| client | [SET_VEHICLE_CURRENT_RPM](https://docs.fivem.net/natives/?_0x2A01A8FC) | CFX/client | `void SET_VEHICLE_CURRENT_RPM(Vehicle vehicle, float rpm)` |
| client | [GET_VEHICLE_CURRENT_GEAR](https://docs.fivem.net/natives/?_0xB4F4E566) | CFX/client | `int GET_VEHICLE_CURRENT_GEAR(Vehicle vehicle)` |
| client | [GET_VEHICLE_HIGH_GEAR](https://docs.fivem.net/natives/?_0xF1D1D689) | CFX/client | `int GET_VEHICLE_HIGH_GEAR(Vehicle vehicle)` |
| client | [GET_VEHICLE_THROTTLE_OFFSET](https://docs.fivem.net/natives/?_0xD1D07351) | CFX/client | `float GET_VEHICLE_THROTTLE_OFFSET(Vehicle vehicle)` |
| client | [GET_ENTITY_SPEED](https://docs.fivem.net/natives/?_0xD5037BA82E12416F) | ENTITY/GTA V client | `float GET_ENTITY_SPEED(Entity entity)` |
| client | [GET_VEHICLE_HANDLING_FLOAT](https://docs.fivem.net/natives/?_0x642FC12F) | CFX/client | `float GET_VEHICLE_HANDLING_FLOAT(Vehicle vehicle, char* class_, char* fieldName)` |
| client | [SET_VEHICLE_HANDLING_FLOAT](https://docs.fivem.net/natives/?_0x488C86D2) | CFX/client | `void SET_VEHICLE_HANDLING_FLOAT(Vehicle vehicle, char* class_, char* fieldName, float value)` |
| client | [MODIFY_VEHICLE_TOP_SPEED](https://docs.fivem.net/natives/?_0x93A3996368C94158) | VEHICLE/GTA V client | `void MODIFY_VEHICLE_TOP_SPEED(Vehicle vehicle, float value)` |
| client | [SET_VEHICLE_CHEAT_POWER_INCREASE](https://docs.fivem.net/natives/?_0xB59E4BD37AE292DB) | VEHICLE/GTA V client | `void SET_VEHICLE_CHEAT_POWER_INCREASE(Vehicle vehicle, float value)` |
| client | [GET_VEHICLE_ENGINE_HEALTH](https://docs.fivem.net/natives/?_0xC45D23BAF168AAB8) | VEHICLE/GTA V client | `float GET_VEHICLE_ENGINE_HEALTH(Vehicle vehicle)` |
| client | [GET_IS_VEHICLE_ENGINE_RUNNING](https://docs.fivem.net/natives/?_0xAE31E7DF9B5B132E) | VEHICLE/GTA V client | `BOOL GET_IS_VEHICLE_ENGINE_RUNNING(Vehicle vehicle)` |
| client | [SET_VEHICLE_ENGINE_ON](https://docs.fivem.net/natives/?_0x2497C4717C8B881E) | VEHICLE/GTA V client | `void SET_VEHICLE_ENGINE_ON(Vehicle vehicle, BOOL value, BOOL instantly, BOOL disableAutoStart)` |
| client | [GET_CONTROL_NORMAL](https://docs.fivem.net/natives/?_0xEC3C9B8D5327B563) | PAD/GTA V client | `float GET_CONTROL_NORMAL(int padIndex, int control)` |
| client | [IS_CONTROL_PRESSED](https://docs.fivem.net/natives/?_0xF3A21BCD95725A4A) | PAD/GTA V client | `BOOL IS_CONTROL_PRESSED(int padIndex, int control)` |
| client | [IS_CONTROL_JUST_PRESSED](https://docs.fivem.net/natives/?_0x580417101DDB492F) | PAD/GTA V client | `BOOL IS_CONTROL_JUST_PRESSED(int padIndex, int control)` |
| client | [GET_GAME_TIMER](https://docs.fivem.net/natives/?_0x9CD27B0045628463) | MISC/GTA V client | `int GET_GAME_TIMER()` |
| client | [SET_NUI_FOCUS](https://docs.fivem.net/natives/?_0x5B98AE30) | CFX/client | `void SET_NUI_FOCUS(BOOL hasFocus, BOOL hasCursor)` |
| client | [SET_NUI_FOCUS_KEEP_INPUT](https://docs.fivem.net/natives/?_0x3FF5E5F8) | CFX/client | `void SET_NUI_FOCUS_KEEP_INPUT(BOOL keepInput)` |
| client | [SEND_NUI_MESSAGE](https://docs.fivem.net/natives/?_0x78608ACB) | CFX/client | `BOOL SEND_NUI_MESSAGE(char* jsonString)` |
| client | [REGISTER_NUI_CALLBACK_TYPE](https://docs.fivem.net/natives/?_0xCD03CDA9) | CFX/client | `void REGISTER_NUI_CALLBACK_TYPE(char* callbackType)` |
| client | [REGISTER_KEY_MAPPING](https://docs.fivem.net/natives/?_0xD7664FD1) | CFX/client | `void REGISTER_KEY_MAPPING(char* commandString, char* description, char* defaultMapper, char* defaultParameter)` |
| client | [REGISTER_COMMAND](https://docs.fivem.net/natives/?_0x5FA79B0F) | CFX/shared | `void REGISTER_COMMAND(char* commandName, func handler, BOOL restricted)` |
| client | [LOAD_RESOURCE_FILE](https://docs.fivem.net/natives/?_0x76A9EE1F) | CFX/shared | `char* LOAD_RESOURCE_FILE(char* resourceName, char* fileName)` |
| client | [GET_CURRENT_RESOURCE_NAME](https://docs.fivem.net/natives/?_0xE5E9EBBB) | CFX/shared | `char* GET_CURRENT_RESOURCE_NAME()` |
| client | [BEGIN_TEXT_COMMAND_THEFEED_POST](https://docs.fivem.net/natives/?_0x202709F4C58A0424) | HUD/GTA V client | `void BEGIN_TEXT_COMMAND_THEFEED_POST(char* text)` |
| client | [ADD_TEXT_COMPONENT_SUBSTRING_PLAYER_NAME](https://docs.fivem.net/natives/?_0x6C188BE134E074AA) | HUD/GTA V client | `void ADD_TEXT_COMPONENT_SUBSTRING_PLAYER_NAME(char* text)` |
| client | [END_TEXT_COMMAND_THEFEED_POST_TICKER](https://docs.fivem.net/natives/?_0x2ED7843F8F801023) | HUD/GTA V client | `int END_TEXT_COMMAND_THEFEED_POST_TICKER(BOOL isImportant, BOOL bHasTokens)` |
| server | [GET_PLAYER_PED](https://docs.fivem.net/natives/?_0x43A66C31C68491C0) | PLAYER/GTA V client | `Ped GET_PLAYER_PED(Player playerId)` |
| server | [GET_VEHICLE_PED_IS_IN](https://docs.fivem.net/natives/?_0x9A9112A0FE9A4713) | PED/GTA V client | `Vehicle GET_VEHICLE_PED_IS_IN(Ped ped, BOOL lastVehicle)` |
| server | [GET_PED_IN_VEHICLE_SEAT](https://docs.fivem.net/natives/?_0xBB40DD2270B65366) | VEHICLE/GTA V client | `Ped GET_PED_IN_VEHICLE_SEAT(Vehicle vehicle, int seatIndex)` |
| server | [GET_ENTITY_MODEL](https://docs.fivem.net/natives/?_0x9F47B058362C84B5) | ENTITY/GTA V client | `Hash GET_ENTITY_MODEL(Entity entity)` |
| server | [GET_ENTITY_TYPE](https://docs.fivem.net/natives/?_0x8ACD366038D14505) | ENTITY/GTA V client | `int GET_ENTITY_TYPE(Entity entity)` |
| server | [DOES_ENTITY_EXIST](https://docs.fivem.net/natives/?_0x7239B21A38F536BA) | ENTITY/GTA V client | `BOOL DOES_ENTITY_EXIST(Entity entity)` |
| server | [NETWORK_GET_ENTITY_FROM_NETWORK_ID](https://docs.fivem.net/natives/?_0xCE4E5D9B0A4FF560) | NETWORK/GTA V client | `Entity NETWORK_GET_ENTITY_FROM_NETWORK_ID(int netId)` |
| server | [GET_VEHICLE_NUMBER_PLATE_TEXT](https://docs.fivem.net/natives/?_0x7CE1CCB9B293020E) | VEHICLE/GTA V client | `char* GET_VEHICLE_NUMBER_PLATE_TEXT(Vehicle vehicle)` |
| server | [GET_PLAYER_ROUTING_BUCKET](https://docs.fivem.net/natives/?_0x52441C34) | CFX/server | `int GET_PLAYER_ROUTING_BUCKET(char* playerSrc)` |
| server | [GET_ENTITY_ROUTING_BUCKET](https://docs.fivem.net/natives/?_0xED4B0486) | CFX/server | `int GET_ENTITY_ROUTING_BUCKET(Entity entity)` |
| server | [GET_PLAYER_IDENTIFIER](https://docs.fivem.net/natives/?_0x7302DBCF) | CFX/server | `char* GET_PLAYER_IDENTIFIER(char* playerSrc, int identiferIndex)` |
| server | GET_PLAYER_IDENTIFIERS | runtime helper ou indisponível | verificar runtime |
| server | [IS_PLAYER_ACE_ALLOWED](https://docs.fivem.net/natives/?_0xDEDAE23D) | CFX/server | `BOOL IS_PLAYER_ACE_ALLOWED(char* playerSrc, char* object)` |
| server | [SET_STATE_BAG_VALUE](https://docs.fivem.net/natives/?_0x8D50E33A) | CFX/shared | `void SET_STATE_BAG_VALUE(char* bagName, char* keyName, char* valueData, int valueLength, BOOL replicated)` |
| server | [GET_RESOURCE_PATH](https://docs.fivem.net/natives/?_0x61DCF017) | CFX/server | `char* GET_RESOURCE_PATH(char* resourceName)` |
| server | [LOAD_RESOURCE_FILE](https://docs.fivem.net/natives/?_0x76A9EE1F) | CFX/shared | `char* LOAD_RESOURCE_FILE(char* resourceName, char* fileName)` |
| server | [GET_CURRENT_RESOURCE_NAME](https://docs.fivem.net/natives/?_0xE5E9EBBB) | CFX/shared | `char* GET_CURRENT_RESOURCE_NAME()` |

## Decisões

- Torque: SET_VEHICLE_CHEAT_POWER_INCREASE aplicado por frame, limites 0..1,3; cálculos em intervalo separado. Nenhum SET_ENTITY_VELOCITY/SET_VEHICLE_FORWARD_SPEED.
- RPM normalizado é convertido em faixa virtual do perfil; não é medição de rotação física. SET_VEHICLE_CURRENT_RPM apenas auxilia lenta e cortes.
- TPS representa demanda de acelerador de controles e GET_VEHICLE_THROTTLE_OFFSET (opcional), não um sensor real.
- GET_VEHICLE_CURRENT_GEAR observa a troca já realizada. Corte simulado após observação; comando manual é a alternativa. Não há sensor de câmbio inventado.
- MODIFY_VEHICLE_TOP_SPEED foi consultada, mas não é usada: os ajustes não aumentam diretamente a velocidade máxima.
- fInitialDriveForce e fDriveInertia são relativos ao snapshot da entidade. Tração/clutch são capturados e restaurados sem ajustes genéricos.
- Native/handling local é limpo na saída, desligamento e encerramento. Entidades destruídas não recebem chamadas de restauração.

- Fonte: https://runtime.fivem.net/doc/natives.json
- Fonte: https://runtime.fivem.net/doc/natives_cfx.json
- Guia JS: https://docs.fivem.net/docs/scripting-manual/runtimes/javascript/
- NUI: https://docs.fivem.net/docs/scripting-manual/nui-development/nui-callbacks/
- Torque por frame: https://github.com/citizenfx/natives/blob/master/VEHICLE/SetVehicleCheatPowerIncrease.md