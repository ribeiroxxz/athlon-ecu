# Validação e homologação

## Registro local

Data: 9 de novembro de 2026. Resultados finais serão registrados após os checks integrados. Nenhuma execução de navegador comprova a integração com o runtime de jogo.

## Homologação necessária no FiveM

Use um servidor de testes com OneSync, dois clientes e as motos/handlings reais da instalação. Não existe sessão de jogo conectada a este trabalho. Os FXServer já existentes na máquina não foram reiniciados ou alterados.

| Critério | Roteiro | Estado em jogo |
|---|---|---|
| Abertura/foco | Cadastrar Bati, F7, ESC, repetir 20 vezes, morrer/sair do banco, parar resource com painel aberto | Pendente |
| Detecção/isolamento | Entrar como piloto, passageiro, carro, moto não cadastrada, alternar duas motos do mesmo modelo | Pendente |
| Mapas reais | Salvar combustível 100→80 em alta carga e ignição +8°, comparar aceleração no mesmo trajeto/condições | Pendente |
| Interpolação | Cruzar faixas RPM/TPS e observar transição sem degraus | Pendente |
| Limitador | Testar ignição/combustível/combinado em três limites, confirmar histerese | Pendente |
| Two Step | Freio+TPS parado, respeitar hold; soltar freio; tentar ativar acima da velocidade limite | Pendente |
| Launch Control | Comparar rampa habilitada/desabilitada após Two Step; cancelar em freio/TPS baixo | Pendente |
| Quickshifter | Observar subida real, corte e retorno; testar redução, baixa RPM e comando manual | Pendente |
| Pops | RPM válido e fechamento de acelerador; volume zero, cada perfil e ausência de estouro em aceleração estável | Pendente |
| Closed Loop/lenta | Aquecer virtualmente, alterar lambda, observar correção gradual limitada e retorno da lenta sem interferir ao rodar | Pendente |
| Logger | Gravar com UI fechada, pausar/retomar, salvar, recarregar, comparar, exportar CSV e testar limite | Pendente |
| Antifurto | Armar na moto A, conferir moto B intacta; reiniciar resource/servidor e reanexar pela garagem; validar bloqueio | Pendente |
| Autorizações | Jogador B tenta calibrar/armar/desarmar A; proprietário concede/remove permissão e testa novamente | Pendente |
| Revisão/concorrência | Dois autorizados tentam salvar a mesma revisão; somente um commit deve valer | Pendente |
| Handling/restauração | Comparar campos antes/depois de sair, trocar, desligar ECU, perder controle e parar resource | Pendente |
| Persistência SQL | Importar schema, testar falha de SQL, reiniciar, recuperar mapas/sessões/lock e confirmar transação | Pendente |
| Multiplayer/migração | Dois pilotos calibram motos distintas; streaming, troca de dono de rede, exclusão/recriação da entidade | Pendente |
| Performance/console | Medir resmon com ECU inativa/ativa/NUI/log, observar F8 e console servidor, checar eventos excessivos | Pendente |

Não classificar o resource como homologado para produção antes de preencher esses resultados. A física depende do handling e do modelo GTA instalado; não existe uma calibração universal validada para todas as motos.
