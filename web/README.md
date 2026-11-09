# NUI Athlon ECU

Aplicação React + TypeScript + Vite + Tailwind CSS, com ícones Lucide e gráficos Recharts. O visual é original, independente da identidade dos módulos físicos.

`npm run dev --workspace web` abre o preview offline na porta 5178. Sem FiveM a telemetria fica vazia. O botão **Iniciar demonstração** habilita dados claramente identificados como simulados e persistência somente no navegador. Esse modo não é ativado no runtime NUI.

No FiveM a interface inicia invisível. Mensagens `open`, `context`, `telemetry`, `audio`, `notice` e `close` são recebidas via `window.message`. O evento `open` contém `VehicleContext` e `ResourceConfig`. A interface não aplica mapas ao motor antes da confirmação do servidor.

Callbacks NUI: `close`, `rpc` (`{method,payload}`) e `logger` (`{action}`). Todas as respostas seguem `{ok:true,data}` ou `{ok:false,error}`. O client injeta o netId atual e mantém as amostras reais do datalogger. O frontend não fornece identidade de proprietário nem potência autorizada.

O editor permite células, linhas e colunas, arraste vertical de valores, passos de 0,1/1/5 e comparação com base/biblioteca. A superfície 3D é uma malha SVG projetada, girável por ponteiro ou setas. Os gráficos exibem somente grandezas virtuais.

Áudio usa WAVs sintetizados originais em `public/audio`; há fallback procedural WebAudio se um arquivo estiver indisponível. O contexto de áudio é liberado pelo primeiro gesto do usuário. O volume geral e as preferências visuais são locais. Atalhos reais são remapeados nas configurações de teclas do FiveM; o painel mostra os padrões configurados pelo servidor.

Os downloads CSV têm todas as amostras da sessão selecionada; somente a visualização de séries longas é reduzida para até 400 pontos. A comparação gráfica normaliza a duração da segunda sessão, identificada como linha tracejada.
