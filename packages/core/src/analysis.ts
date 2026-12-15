import { analyzeScript, scriptLanguageForExtension } from "./script-analyzer.js";
import { inspectArchiveEntries } from "./archive-inspector.js";
import fs from "node:fs/promises";
import { statSync } from "node:fs";
import path from "node:path";
import AdmZip from "adm-zip";
import {
  analyzeDownloadFilename,
  type AnalysisResult,
  type HeuristicRuleId,
} from "@cybersafe/shared-types";
import { sha256File } from "./hashing.js";
import {
  DEV_CANARY_SIGNATURE,
  getDevCanaryContent,
  isDevCanaryEnabled,
  type SignatureDatabase,
  type SignatureRecord,
} from "./signatures.js";
import type { TrustEngine } from "./trust.js";
import { MAX_YARA_SCAN_FILE_BYTES, YaraScanError, type YaraEngine, type YaraMatch } from "./yara.js";
import type { ClamavBridge, ClamavFileOutcome, ClamavJobPriority } from "./clamav.js";
import { scoreThreat, type AuthenticodeStatus } from "./scoring.js";

const MAGIC_NUMBERS: Record<string, string> = {
  "4d5a": "MZ",
  "504b0304": "ZIP",
  "504b0506": "ZIP",
  "504b0708": "ZIP",
  "7f454c46": "ELF",
  "25504446": "PDF",
};

const RAR4_SIGNATURE = Buffer.from("526172211a0700", "hex");
const RAR5_SIGNATURE = Buffer.from("526172211a070100", "hex");

const EXECUTABLE_EXTENSIONS = new Set([
  ".exe", ".bat", ".cmd", ".msi", ".scr", ".ps1", ".js", ".vbs", ".com",
]);

function detectMagic(buffer: Buffer): string | undefined {
  const header = buffer.toString("hex", 0, Math.min(4, buffer.length)).toLowerCase();
  return Object.entries(MAGIC_NUMBERS).find(([magic]) => header.startsWith(magic))?.[1];
}

function calculateEntropy(buffer: Buffer) {
  const freq = new Map<number, number>();
  for (const byte of buffer) freq.set(byte, (freq.get(byte) ?? 0) + 1);
  let entropy = 0;
  const len = buffer.length || 1;
  for (const count of freq.values()) {
    const p = count / len;
    entropy -= p * Math.log2(p);
  }
  return entropy;
}

export interface AnalyzerDependencies {
  signatures: SignatureDatabase;
  trust: TrustEngine;
  yara: YaraEngine;
  /** Opcional: se existir, o clamscan é usado; caso contrário o motor é reportado como unavailable. */
  clamav?: ClamavBridge;
}

export class MalwareAnalyzer {
  constructor(private readonly deps: AnalyzerDependencies) {}

  async analyze(
    artifactPath: string,
    signer?: string,
    signatureStatus: AuthenticodeStatus = "unavailable",
    options?: { signal?: AbortSignal; clamavOutcome?: ClamavFileOutcome; priority?: ClamavJobPriority; inspectionBytes?: number },
  ): Promise<AnalysisResult> {
    // A signer name, or lack of one, does not establish signature validity.
    const verifiedSigner = signatureStatus === "verified" || signatureStatus === "trusted" ? signer : undefined;
    const fileName = path.basename(artifactPath);
    const extension = path.extname(fileName).toLowerCase();
    const metadata = analyzeDownloadFilename(fileName);
    const sha256 = await sha256File(artifactPath);
    const stats = statSync(artifactPath);
    
    // Gatekeeper para arquivos gigantes (previne crash de memória e lentidão)
    if (stats.size > MAX_YARA_SCAN_FILE_BYTES) {
      return this.generateResultForLargeFile(artifactPath, sha256, stats, fileName, extension, verifiedSigner, signatureStatus);
    }

    const fileHandle = await fs.open(artifactPath, "r");
    const header = Buffer.alloc(8192);
    let bytesRead = 0;
    try {
      ({ bytesRead } = await fileHandle.read(header, 0, header.length, 0));
    } finally {
      // Uma falha de leitura não pode deixar o descriptor aberto.
      await fileHandle.close().catch(() => undefined);
    }
    const sample = header.slice(0, Math.max(bytesRead, 1));
    const magic = detectMagic(sample);
    // Fail closed on a RAR marker without enough bytes for even the first block header.
    const rarHeaderTruncated = (stats.size < 14 && sample.subarray(0, 7).equals(RAR4_SIGNATURE)) ||
      (stats.size < 15 && sample.subarray(0, 8).equals(RAR5_SIGNATURE));
    const entropy = Number(calculateEntropy(sample).toFixed(2));
    
    // Uma falha do motor YARA é uma lacuna de análise, nunca uma lista vazia de
    // deteções: zero matches só é válido quando o scanner terminou a leitura.
    let yaraMatches: YaraMatch[] = [];
    let yaraScanInconclusive = false;
    // Um prazo vencido não é a mesma coisa que um erro de leitura: o motor
    // chegou a correr e pode ter visto parte do ficheiro. O factor publicado
    // diz qual dos dois aconteceu, para o utilizador não ler "motor avariado"
    // quando o que houve foi um ficheiro lento.
    let yaraTimedOut = false;
    const timing = process.env.CYBERSAFE_DEBUG_SCAN === "1";
    const yaraStarted = timing ? Date.now() : 0;
    try {
      yaraMatches = await this.deps.yara.scanFile(artifactPath, { signal: options?.signal });
    } catch (error) {
      yaraScanInconclusive = true;
      yaraTimedOut = error instanceof YaraScanError && error.code === "timeout";
      console.error(
        "[Analysis] O motor YARA não conseguiu avaliar o ficheiro.",
        error instanceof Error ? error.name : "unknown error",
      );
    }
    if (timing) console.log(`[ScanPerf] ENGINE_PHASE engine=yara elapsedMs=${Date.now() - yaraStarted} outcome=${yaraTimedOut ? "timeout" : yaraScanInconclusive ? "error" : "completed"}`);
    const strongYaraMatches = yaraMatches.filter(match => match.evidence === "strong").length;
    
    // Scan com ClamAV — só quando o binário existe; nunca simula proteção.
    // O signal propaga-se para que cancelar um scan termine o clamscan em
    // curso em vez de o deixar a varrer sozinho com ~1 GB de RAM.
    //
    // O `verdict` é tão importante como o `detected`. Um `error` significa "o
    // motor não conseguiu avaliar este ficheiro" — e o ficheiro pode ter
    // deixado de existir a meio (medido: o Defender apaga-o enquanto o
    // clamscan o abre). Tratar isso como `detected: false` é publicar um
    // veredicto sobre um ficheiro que ninguém examinou.
    // HashDB ANTES do ClamAV: o SHA-256 do ficheiro inteiro já está calculado e
    // a consulta custa microssegundos. No tempo real, um hash exato que coincide
    // com uma assinatura verificada é prova definitiva; esperar pela vaga global
    // e pela recarga da base do clamscan (~15 s medidos) só atrasava a deteção
    // e a quarentena. Análises manuais continuam a correr todos os motores.
    const signatureStarted = timing ? Date.now() : 0;
    const signatureMatch = this.deps.signatures.match(sha256);
    if (timing) console.log(`[ScanPerf] ENGINE_PHASE engine=hashdb elapsedMs=${Date.now() - signatureStarted} outcome=${signatureMatch ? "match" : "clean"}`);
    const hashIsProof = !!signatureMatch && signatureMatch.source !== DEV_CANARY_SIGNATURE.source;
    const clamavSkippedByHash = hashIsProof && options?.priority === "realtime" && !options?.clamavOutcome;

    let clamavDetected = false;
    let clamavVerdict: "detected" | "clean" | "error" | undefined;
    let clamavDetail: string | undefined;
    const clamavStarted = timing ? Date.now() : 0;
    if (options?.clamavOutcome) {
      // BATCH (Fase 4). O veredicto já foi obtido numa única invocação para
      // todos os ficheiros; aqui só se consome. O caminho por omissão continua
      // a ser `scanFile`, para que um scan avulso (processo, ficheiro
      // observado) não dependa de nenhum prefetch.
      clamavDetected = options.clamavOutcome.verdict === "detected";
      clamavVerdict = options.clamavOutcome.verdict;
      clamavDetail = options.clamavOutcome.detail;
    } else if (this.deps.clamav && !clamavSkippedByHash) {
      // A prioridade desce até à vaga global: uma análise automática de
      // ficheiro/processo é BACKGROUND e nunca pode ultrapassar o scan que o
      // utilizador pediu (P0 SCANNER_RUNTIME_ZERO_PROGRESS). Sem isto, os
      // `scanId=n/a` enchiam a fila à frente do Quick Scan.
      try {
        const clamResult = await this.deps.clamav.scanFile(artifactPath, {
          signal: options?.signal,
          priority: options?.priority,
          inspectionBytes: options?.inspectionBytes,
        });
        clamavDetected = clamResult.detected;
        clamavVerdict = clamResult.verdict ?? (clamResult.detected ? "detected" : "error");
        clamavDetail = clamResult.detail;
      } catch (error) {
        // Uma exceção do motor não pode apagar uma deteção já obtida noutro
        // motor nem pode ser lida como "sem ameaça". O detalhe é estático:
        // não expõe caminhos, stack ou mensagens do processo.
        clamavDetected = false;
        clamavVerdict = "error";
        clamavDetail = "O motor antivírus não conseguiu avaliar este ficheiro.";
        console.error(
          "[Analysis] ClamAV não conseguiu avaliar o ficheiro.",
          error instanceof Error ? error.name : "unknown error",
        );
      }
    }
    if (timing) console.log(`[ScanPerf] ENGINE_PHASE engine=clamav elapsedMs=${Date.now() - clamavStarted} source=${options?.clamavOutcome ? "batch-cache" : "direct"} outcome=${clamavVerdict ?? "unavailable"}`);
    const analysisCancelled = options?.signal?.aborted === true;

    // Canário dev-only (benigno): detetado por hash (conteúdo exato) ou por
    // conteúdo no cabeçalho já lido (robusto a newline/BOM do teste manual).
    // Em NODE_ENV=production nunca deteta — segue como ficheiro limpo.
    let devCanary: SignatureRecord | undefined;
    if (isDevCanaryEnabled()) {
      if (signatureMatch?.source === DEV_CANARY_SIGNATURE.source) {
        devCanary = signatureMatch;
      } else {
        // Conteúdo registado apenas por fixtures de teste. Vazio numa app
        // empacotada, por isso a app nunca pode sinalizar o próprio bundle.
        const canaryContent = getDevCanaryContent();
        if (canaryContent.length > 0 && sample.toString("utf8").includes(canaryContent)) {
          devCanary = DEV_CANARY_SIGNATURE;
        }
      }
    }
    // O canário NÃO usa o caminho known_bad_hash: severity media, sem quarentena.
    const knownBadHash = !!signatureMatch && !devCanary;

    const trust = this.deps.trust.evaluate({ sha256, artifactPath, signer: verifiedSigner });

    const rules = new Set<HeuristicRuleId>(metadata.rulesTriggered);
    const isExecutable = EXECUTABLE_EXTENSIONS.has(extension) || magic === "MZ";

    if (knownBadHash) rules.add("known_bad_hash");
    if (devCanary) rules.add("dev_canary_signature");
    if (yaraMatches.length > 0) rules.add("yara_match");
    if (clamavDetected) rules.add("known_malware");
    const location = artifactPath.toLowerCase();
    if (location.includes("\\downloads\\") || location.includes("\\temp\\") ||
        (process.platform === "linux" && /\/(?:downloads|tmp|temp)\//.test(location))) {
      rules.add("suspicious_location");
    }
    if (trust.publisherTrusted) rules.add("trusted_publisher");
    if (trust.systemPathTrusted) rules.add("trusted_system_path");
    if (signatureStatus === "unsigned" && isExecutable) rules.add("unsigned_binary");
    if (entropy > 7.4) rules.add("high_entropy");
    let zipCoverageGap: { id: string; label: string } | undefined;
    if (magic === "ZIP" || extension === ".zip") {
      try {
        const entries = new AdmZip(artifactPath).getEntries();
        const findings = new Set(inspectArchiveEntries(entries.map((entry) => ({
          name: entry.entryName,
          isDirectory: entry.isDirectory,
          size: entry.header.size,
          compressedSize: entry.header.compressedSize,
          flags: entry.header.flags,
        }))).map((finding) => finding.id));
        if (findings.has("executable-entry")) rules.add("archive_with_exe");
        if (findings.has("double-extension-entry")) rules.add("double_extension");
        if (findings.has("encrypted-entry")) {
          zipCoverageGap = {
            id: "archive-entry-encrypted",
            label: "O arquivo ZIP contém ficheiros cifrados que não puderam ser inspecionados.",
          };
        }
      } catch {
        zipCoverageGap = {
          id: "archive-metadata-unreadable",
          label: "Não foi possível ler a estrutura do arquivo ZIP.",
        };
      }
    }

    const scriptLanguage = scriptLanguageForExtension(extension);
    if (scriptLanguage !== "unknown" && stats.size <= 2 * 1024 * 1024) {
      // Só combinações fortes pontuam: um sinal isolado aparece em scripts legítimos.
      const script = analyzeScript(await fs.readFile(artifactPath, "utf8"), scriptLanguage);
      if (script.combinations.length > 0) rules.add("suspicious_script");
    }

    const scanInconclusive =
      rarHeaderTruncated ||
      !!zipCoverageGap ||
      analysisCancelled ||
      yaraScanInconclusive ||
      (!clamavSkippedByHash && clamavVerdict !== "clean" && clamavVerdict !== "detected");
    // A lacuna entra no resumo com peso zero e nunca conta como deteção.
    if (scanInconclusive) rules.add("scan_inconclusive");

    const score = scoreThreat({
      signatureMatch: knownBadHash,
      yaraMatches: yaraMatches.length,
      strongYaraMatches,
      signatureStatus,
      rulesTriggered: Array.from(rules),
      trustDecision: trust.decision,
    });

    // Com o scan inconclusivo, a confiança no veredicto cai. Dizer "limpo,
    // com 92% de certeza" sobre um ficheiro que o motor não conseguiu abrir é
    // a forma mais concreta de mentir. A confiança reflete o que foi medido.
    const baseConfidence = knownBadHash || devCanary ? 0.99 : strongYaraMatches > 0 ? 0.92 : metadata.confidence;

    return {
      artifactPath,
      fileName,
      sha256,
      // O veredicto NUNCA diz "safe" sobre um ficheiro que o motor não
      // examinou. `scan_inconclusive` tem peso 0 (um motor que não leu não é
      // uma ameaça), mas peso 0 faz `hasStrongEvidence` falso e o `scoring`
      // caía no `else` que devolve "safe" — publicando um veredicto sobre um
      // ficheiro que ninguém abriu. "inconclusive" é a única resposta honesta:
      // não é ameaça, não é garantia, é lacuna.
      verdict: scanInconclusive && score.verdict === "safe" ? "inconclusive" : score.verdict,
      severity: score.severity,
      riskScore: score.riskScore,
      // Um motor que não concluiu é lacuna DITA (fator abaixo), mas não enfraquece
      // uma prova por hash exato: antes, um timeout do ClamAV sob carga baixava a
      // confiança para 0,3 e bloqueava a quarentena automática dessa deteção.
      confidence: scanInconclusive && !knownBadHash ? Math.min(baseConfidence, 0.3) : baseConfidence,
      rulesTriggered: Array.from(rules),
      // (ver o comentário do `verdict` abaixo)
      factors: scanInconclusive
        ? [
            ...score.factors,
            ...(yaraScanInconclusive
              ? [yaraTimedOut
                  ? {
                      id: "yara-timeout",
                      label: "O motor YARA excedeu o tempo limite e não concluiu a análise deste ficheiro.",
                      weight: 0,
                      category: "heuristic" as const,
                    }
                  : {
                      id: "yara-inconclusive",
                      label: "O motor YARA não conseguiu avaliar este ficheiro.",
                      weight: 0,
                      category: "heuristic" as const,
                    }]
              : []),
            ...(!clamavSkippedByHash && clamavVerdict !== "clean" && clamavVerdict !== "detected"
              ? [{
                  id: "clamav-inconclusive",
                  label: clamavDetail ?? "O motor de scan não conseguiu avaliar este ficheiro",
                  weight: 0,
                  category: "heuristic" as const,
                }]
              : []),
            ...(rarHeaderTruncated
              ? [{
                  id: "archive-header-truncated",
                  label: "O cabeçalho do arquivo RAR está incompleto.",
                  weight: 0,
                  category: "heuristic" as const,
                }]
              : []),
            ...(zipCoverageGap
              ? [{ ...zipCoverageGap, weight: 0, category: "heuristic" as const }]
              : []),
            ...(analysisCancelled
              ? [{
                  id: "scan-cancelled",
                  label: "Análise cancelada antes de concluir: o resultado não é um veredicto de segurança.",
                  weight: 0,
                  category: "policy" as const,
                }]
              : []),
          ]
        : clamavSkippedByHash
          ? [...score.factors, {
              id: "clamav-skipped-known-hash",
              label: "ClamAV não consultado: o SHA-256 do ficheiro inteiro coincide com uma assinatura verificada da base de hashes.",
              weight: 0,
              category: "signature" as const,
            }]
          : score.factors,
      recommendedAction: score.recommendedAction,
      signer,
      publisherTrusted: trust.publisherTrusted,
      systemPathTrusted: trust.systemPathTrusted,
      isExecutable,
      magicNumber: magic,
      detectedExtension: magic === "MZ" ? ".exe" : magic === "ZIP" ? ".zip" : "",
      extension,
      size: stats.size,
      entropy,
      scanTimestamp: new Date().toISOString(),
    };
  }

  private generateResultForLargeFile(artifactPath: string, sha256: string, stats: any, fileName: string, extension: string, signer?: string, signatureStatus: AuthenticodeStatus = "unavailable"): AnalysisResult {
    const trust = this.deps.trust.evaluate({ sha256, artifactPath, signer });
    const rules = new Set<HeuristicRuleId>();
    const signature = this.deps.signatures.match(sha256);
    const knownBadHash = !!signature && signature.source !== DEV_CANARY_SIGNATURE.source;
    if (knownBadHash) rules.add("known_bad_hash");
    rules.add("scan_inconclusive");
    
    if (trust.publisherTrusted) rules.add("trusted_publisher");
    if (trust.systemPathTrusted) rules.add("trusted_system_path");
    if (signatureStatus === "unsigned" && (extension === ".exe" || extension === ".msi")) rules.add("unsigned_binary");

    const score = scoreThreat({
      signatureMatch: knownBadHash,
      yaraMatches: 0,
      signatureStatus,
      rulesTriggered: Array.from(rules),
      trustDecision: trust.decision,
    });

    return {
      artifactPath,
      fileName,
      sha256,
      verdict: score.verdict === "safe" ? "inconclusive" : score.verdict,
      severity: score.severity,
      riskScore: score.riskScore,
      confidence: knownBadHash ? 0.99 : 0.3,
      rulesTriggered: Array.from(rules),
      factors: [...score.factors, {id:"large-file-limit",category:"heuristic",label:"Ficheiro acima de 100 MiB: análise de conteúdo não realizada por limite de recursos.",weight:0}],
      recommendedAction: score.recommendedAction,
      signer,
      publisherTrusted: trust.publisherTrusted,
      systemPathTrusted: trust.systemPathTrusted,
      isExecutable: EXECUTABLE_EXTENSIONS.has(extension),
      magicNumber: undefined,
      detectedExtension: extension,
      extension,
      size: stats.size,
      entropy: 0,
      scanTimestamp: new Date().toISOString(),
    };
  }
}
