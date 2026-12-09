// Conteúdo das páginas. Só factos verificáveis no repositório; o que não existe
// ainda fica marcado como planeado. Nenhum preço, cliente ou número inventado.
const REPO = 'https://github.com/MatrixChill/cybersafe-assistant';

export const NAV = [
  ['index.html', 'Início'], ['funcionalidades.html', 'Funcionalidades'], ['downloads.html', 'Downloads'],
  ['edicoes.html', 'Edições'], ['documentacao.html', 'Documentação'], ['roadmap.html', 'Roadmap'],
  ['estado.html', 'Estado'], ['transparencia.html', 'Transparência'], ['apoiar.html', 'Apoiar'],
  ['suporte.html', 'Suporte'], ['faq.html', 'FAQ'],
];

const page = (file, title, description, body) => ({ file, title, description, body });

export const PAGES = [
  page('index.html', 'Início', 'Assistente de segurança local e de código aberto para Windows e Linux.', `
<section class="hero"><h1>Segurança local, explicada em português</h1>
<p>O CyberSafe analisa ficheiros, processos e dispositivos USB no próprio computador e explica o que encontrou. O núcleo de proteção é gratuito e de código aberto.</p>
<p class="cta"><a class="button" href="downloads.html">Ver downloads</a> <a href="estado.html">Estado das versões</a></p></section>
<section><h2>Áreas</h2><ul class="cards">
<li><a href="funcionalidades.html">Funcionalidades</a></li><li><a href="edicoes.html">Comparação de edições</a></li>
<li><a href="educacao.html">Área de educação</a></li><li><a href="empresas.html">Área de empresas</a></li>
<li><a href="changelog.html">Changelog</a></li><li><a href="transparencia.html">Transparência</a></li></ul></section>`),
  page('funcionalidades.html', 'Funcionalidades', 'O que o CyberSafe faz hoje e o que está planeado.', `
<h1>Funcionalidades</h1>
<h2>Disponível nas versões de teste</h2><ul>
<li>Análise de ficheiros com ClamAV, regras YARA, base de hashes e análise nativa.</li>
<li>Proteção em tempo real com estado honesto: uma análise incompleta aparece como inconclusiva, nunca como segura.</li>
<li>Quarentena e restauro, exclusões e controlo de USB.</li>
<li>Correlação entre motores: indica quando vários motores independentes concordam.</li>
<li>Consulta opcional de reputação por hash, só com consentimento e chave guardada cifrada (edição Community).</li></ul>
<h2>Planeado</h2><p>Ver o <a href="roadmap.html">roadmap</a>: motor nativo em C++, Archive Inspector, Script Analyzer, Developer Shield, Anti-Stealer, Network Shield passivo, centro de investigação e proteção antes da execução.</p>`),
  page('downloads.html', 'Downloads', 'Versões de teste para Windows e Linux.', `
<h1>Downloads</h1>
<p class="warn" role="note">Ainda não há versão estável. As versões publicadas são de teste e não substituem um antivírus certificado.</p>
<ul><li>Windows: candidatos de teste na página de <a href="${REPO}/releases">releases</a>. A versão estável para Windows está em NO-GO até haver assinatura de código.</li>
<li>Arch Linux e Nigor: pacote experimental Preview 4 (0.2.6rc1-9), só instalação manual. O SHA-256 publicado confirma a integridade da transferência, mas não substitui uma assinatura digital.</li></ul>`),
  page('edicoes.html', 'Comparação de edições', 'Diferenças entre Community, Research e Professional.', `
<h1>Comparação de edições</h1>
<div class="table-wrap"><table><caption>O núcleo de proteção é igual em todas as edições</caption>
<thead><tr><th scope="col">Capacidade</th><th scope="col">Community</th><th scope="col">Research</th><th scope="col">Professional</th></tr></thead>
<tbody><tr><th scope="row">Motores locais e tempo real</th><td>Sim</td><td>Sim</td><td>Sim</td></tr>
<tr><th scope="row">Consulta pública de reputação por hash</th><td>Opcional</td><td>Opcional, após confirmar elegibilidade</td><td>Não incluída</td></tr>
<tr><th scope="row">Suporte profissional</th><td>Comunidade</td><td>Comunidade</td><td>Planeado</td></tr>
<tr><th scope="row">Gestão de organizações</th><td>Não</td><td>Não</td><td>Planeado</td></tr></tbody></table></div>
<p>A edição Professional não inclui o adaptador da API pública do VirusTotal, porque os termos dessa API proíbem o uso comercial. A separação é verificada na CI.</p>`),
  page('documentacao.html', 'Documentação', 'Guias de instalação, utilização e desenvolvimento.', `
<h1>Documentação</h1><ul>
<li><a href="${REPO}#readme">README e instalação</a></li><li><a href="${REPO}/tree/main/docs">Documentação técnica</a></li>
<li><a href="${REPO}/blob/main/SECURITY.md">Política de segurança</a></li><li><a href="${REPO}/blob/main/CONTRIBUTING.md">Como contribuir</a></li></ul>`),
  page('roadmap.html', 'Roadmap', 'Ordem prevista do trabalho de proteção.', `
<h1>Roadmap de proteção</h1><ol>
<li>Correlação multimotor <span class="tag">em revisão</span></li><li>Motor nativo em C++</li><li>Archive Inspector</li><li>Script Analyzer</li>
<li>Developer Shield</li><li>Anti-Stealer</li><li>Network Shield passivo</li><li>Centro de investigação</li><li>MATRIX</li><li>Proteção antes da execução</li></ol>
<p>A ordem pode mudar. Datas só são anunciadas quando o trabalho estiver testado.</p>`),
  page('changelog.html', 'Changelog', 'Alterações por versão.', `
<h1>Changelog</h1><p>O histórico completo está nas <a href="${REPO}/releases">releases</a> e no <a href="${REPO}/commits/main">registo de commits</a>.</p>
<h2>Nigor Preview 4 (0.2.6rc1-9)</h2><p>Pacote experimental para instalação manual, com changelog completo desde a Preview 3 anexado à release.</p>`),
  page('estado.html', 'Estado das versões', 'Estado atual de cada canal.', `
<h1>Estado das versões</h1><div class="table-wrap"><table><thead><tr><th scope="col">Canal</th><th scope="col">Estado</th></tr></thead><tbody>
<tr><th scope="row">Windows estável</th><td>NO-GO: sem assinatura de código</td></tr>
<tr><th scope="row">Windows candidato</th><td>Testes internos</td></tr>
<tr><th scope="row">Arch / Nigor</th><td>Preview experimental, instalação manual</td></tr>
<tr><th scope="row">Atualizações automáticas Linux</th><td>Só versões estáveis assinadas</td></tr></tbody></table></div>`),
  page('transparencia.html', 'Transparência', 'Como o projeto trata dados, licenças e builds.', `
<h1>Transparência</h1><ul>
<li>Análise local: os ficheiros não saem do computador. A consulta de reputação envia só o hash, e só se a ativar.</li>
<li>Código aberto sob licença MIT, com avisos de terceiros publicados junto de cada pacote.</li>
<li>Somas SHA-256 publicadas para cada artefacto. A assinatura de código para Windows está pendente (pedido ao SignPath Foundation em análise).</li>
<li>Sem telemetria por omissão. Ver a <a href="privacidade.html">política de privacidade</a>.</li></ul>`),
  page('apoiar.html', 'Apoiar o projeto', 'Formas de apoiar o desenvolvimento.', `
<h1>Apoiar o projeto</h1><p>O núcleo de proteção continua gratuito. Os apoios pagam o tempo de desenvolvimento, a infraestrutura e a assinatura de código.</p>
<ul><li>GitHub Sponsors <span class="tag">em preparação</span></li><li>Supporter <span class="tag">em preparação</span></li><li>Donativos <span class="tag">em preparação</span></li>
<li>Contribuir com código, testes ou traduções no <a href="${REPO}">GitHub</a>.</li></ul>
<p>Ainda não há forma de pagamento ativa.</p>`),
  page('suporte.html', 'Suporte', 'Onde pedir ajuda.', `
<h1>Suporte</h1><ul><li>Problemas e pedidos: <a href="${REPO}/issues">issues no GitHub</a>.</li>
<li>Vulnerabilidades: seguir o <a href="${REPO}/blob/main/SECURITY.md">SECURITY.md</a>, nunca em issues públicas.</li>
<li>Suporte profissional: planeado, ainda não disponível.</li></ul>`),
  page('faq.html', 'FAQ', 'Perguntas frequentes.', `
<h1>Perguntas frequentes</h1>
<details><summary>O CyberSafe substitui o antivírus do sistema?</summary><p>Não. É um projeto em desenvolvimento e as versões atuais são de teste.</p></details>
<details><summary>É gratuito?</summary><p>Sim. O núcleo de proteção é gratuito e de código aberto, sem bloqueios artificiais.</p></details>
<details><summary>Envia os meus ficheiros para a internet?</summary><p>Não. A análise é local. A consulta opcional de reputação envia apenas o hash do ficheiro.</p></details>
<details><summary>Porque é que o Windows mostra um aviso ao instalar?</summary><p>Porque o instalador ainda não tem assinatura de código.</p></details>`),
  page('empresas.html', 'Empresas', 'Área para organizações.', `
<h1>Área de empresas</h1><p>Planeado: gestão de dispositivos e organizações, relatórios e suporte profissional. Ainda não há serviço comercial ativo.</p>`),
  page('educacao.html', 'Educação', 'Área para escolas e formação.', `
<h1>Área de educação</h1><p>Planeado: materiais de sensibilização em português e uso em sala de aula. O projeto nasceu num contexto escolar (PAP).</p>`),
  page('privacidade.html', 'Privacidade', 'Rascunho da política de privacidade.', `
<h1>Política de privacidade</h1>
<p class="warn" role="note">Rascunho para revisão jurídica. Não está em vigor.</p>
<h2>A aplicação</h2><p>O CyberSafe Assistant funciona localmente. Não envia ficheiros nem telemetria. A consulta opcional por hash a serviços externos só acontece com consentimento explícito e envia apenas o hash.</p>
<h2>Este site</h2><p>Não usa cookies de rastreio nem ferramentas de análise.</p>
<h2>Serviços pagos futuros</h2><p>Se existirem contas, serão tratados apenas os dados necessários ao serviço, de acordo com o RGPD, com direitos de acesso, retificação, portabilidade e eliminação.</p>
<h2>Contacto</h2><p>Através das issues do repositório até haver um contacto dedicado.</p>
`),
];
