# Estado do projeto

[English](project-status.md) · Verificado a 2026-12-10 contra as tags de release, o `main` e os PRs abertos.

Cada funcionalidade aparece no estado mais conservador que se lhe aplica.

## Disponível nas releases públicas
Windows v0.2.4 (estável, Setup sem assinatura), Windows 0.2.5-rc.4 (pré-release), Arch Preview 4, Nigor Preview 4 e Linux Lite Preview 1 (DEB/AppImage):
- Análise de ficheiros (rápida e personalizada), com cancelamento, histórico e relatórios PDF
- Quatro motores: ClamAV, YARA, HashDB e scanner nativo C++, com estados de saúde e resultados inconclusivos visíveis
- Monitorização de ficheiros e processos; quarentena com restauro controlado
- Diagnóstico local MATRIX (a IA online é opcional e exige configuração e consentimento)
- PC Center, Gestor de Tarefas (Windows), diagnóstico de otimização e análise USB
- Manifestos de atualização assinados; no Windows, a instalação continua manual

## Integrado no `main`, ainda não distribuído
- Reforço da inspeção preventiva Linux: a identidade da cópia analisada é revalidada antes do veredicto (PR #37)
- Ficheiros de comunidade: guia de contribuição, código de conduta e política de segurança (PR #35)

## Em desenvolvimento num PR
- **Anti-Stealer** (ETW no Windows, fanotify no Linux), **Network Shield** e **Centro de Investigação**: PR #34. Exige revisão humana independente antes do merge.
- Explicações locais de incidentes pelo MATRIX: PR #36, que depende do #34.

## Experimental em laboratório
- Prevenção na execução em Linux: uma demonstração de laboratório autorizou um ELF benigno e recusou outro com `EPERM`. **Não** faz parte de nenhum pacote distribuído.
- Percurso Wine e captura ETW em hardware real: só existe o plano de validação.
- Perfil "Ultra Lite" de 1 a 1,5 GiB: nos últimos ensaios, 88 de 216 resultados ficaram inconclusivos e o ClamAV não conseguiu funcionar a 1 GiB. Não afirmamos cobertura completa nestes valores de memória.

## Planeado
- Assinatura Authenticode (consulta à SignPath Foundation pendente), distribuição WinGet/AUR, MATRIX no Developer Shield, Script Analyzer e Archive Inspector, auditoria de segurança independente.

## O que não afirmamos
- O Windows Stable com instalador assinado está em **NO-GO** até haver assinatura e validação em máquina real.
- O número de testes não é uma taxa de deteção antivírus. Os downloads das releases incluem os testes do próprio mantenedor e não correspondem a utilizadores únicos.
