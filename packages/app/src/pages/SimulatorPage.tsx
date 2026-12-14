import { useAppLanguage } from "../contexts/AppLanguageContext";
import { getAuthToken } from "../lib/authSession";
import { Shield, ExternalLink, CheckCircle2, XCircle, Trophy, RotateCcw, ArrowRight, Sparkles, Star, Target } from "lucide-react"
import { useState, useEffect } from "react"
import { TRAINING_SCENARIOS, type TrainingScenario } from "@cybersafe/shared-types"
import { cn } from "@/lib/utils"
import { MatrixAvatar } from "../components/MatrixAvatar"
import { trainingScenarioCopy } from "../lib/trainingScenarioCopy";

type Answer = "safe" | "dangerous" | null

interface ScenarioResult {
  scenario: TrainingScenario
  userAnswer: Answer
  correct: boolean
}

// S3: a API local só escuta em loopback IPv4 e /api/training-score é uma rota
// privada. 127.0.0.1 (nunca "localhost", que pode resolver para ::1) e o token
// da sessão lido do armazenamento local, sem credenciais no código.
//
// A porta NÃO é fixa: o runner publica a base isolada da sessão em
// `window.__CYBERSAFE_API_BASE__` (o mesmo preload que AuthContext/AIAssistant
// usam). Hardcodar 4000 fazia a leitura/gravação falhar em silêncio nas sessões
// isoladas (p. ex. 4100).
export function simulatorApiBase(
  win: { __CYBERSAFE_API_BASE__?: string } | undefined = typeof window !== "undefined"
    ? (window as unknown as { __CYBERSAFE_API_BASE__?: string })
    : undefined,
): string {
  const publicado = typeof win?.__CYBERSAFE_API_BASE__ === "string"
    ? win.__CYBERSAFE_API_BASE__.trim()
    : "";
  return (publicado || "http://127.0.0.1:4000").replace(/\/+$/, "")
}
/**
 * O placar do cenário: acertos sobre o TOTAL do desafio.
 *
 * Antes era `score/currentIndex + (respondida ? 1 : 0)`: no primeiro cenário,
 * antes de responder, o ecrã mostrava «0/0» — uma fração sem denominador, ou
 * seja um zero por ausência de resposta apresentado como medição. O total do
 * desafio é conhecido desde o início, por isso é ele o denominador; sem
 * cenários não há placar nenhum e diz-se «—».
 */
export function placarCenarios(acertos: number, total: number): string {
  if (!Number.isFinite(total) || total <= 0) return "—";
  const seguros = Number.isFinite(acertos) ? Math.max(0, Math.min(acertos, total)) : 0;
  return `${seguros}/${total}`;
}



function authHeaders(): Record<string, string> {
  try {
    const token = getAuthToken()
    return token ? { Authorization: `Bearer ${token}` } : {}
  } catch {
    return {}
  }
}

export default function SimulatorPage() {
  const { language, text } = useAppLanguage();
  const [gameState, setGameState] = useState<"menu" | "playing" | "result">("menu")
  const [currentIndex, setCurrentIndex] = useState(0)
  const [selectedAnswer, setSelectedAnswer] = useState<Answer>(null)
  const [showExplanation, setShowExplanation] = useState(false)
  const [results, setResults] = useState<ScenarioResult[]>([])
  const [pastScores, setPastScores] = useState<{ score: number; completedAt: string }[]>([])
  const [scenarios, setScenarios] = useState<TrainingScenario[]>([])

  // Load past scores
  useEffect(() => {
    fetch(`${simulatorApiBase()}/api/training-score`, { headers: authHeaders() })
      .then(r => r.json())
      .then(data => {
        if (data.recentResults) setPastScores(data.recentResults.slice(0, 5))
      })
      .catch(() => {})
  }, [gameState])

  const startGame = () => {
    // Shuffle scenarios and pick 6
    const shuffled = [...TRAINING_SCENARIOS].sort(() => Math.random() - 0.5)
    setScenarios(shuffled.slice(0, 6))
    setCurrentIndex(0)
    setResults([])
    setSelectedAnswer(null)
    setShowExplanation(false)
    setGameState("playing")
  }

  const handleAnswer = (answer: Answer) => {
    if (selectedAnswer || !answer) return
    setSelectedAnswer(answer)

    const scenario = scenarios[currentIndex]
    const correct = (answer === "safe" && scenario.isSafe) || (answer === "dangerous" && !scenario.isSafe)
    
    setResults(prev => [...prev, { scenario, userAnswer: answer, correct }])
    
    // Show explanation after a short delay
    setTimeout(() => setShowExplanation(true), 400)
  }

  const nextScenario = () => {
    if (currentIndex + 1 >= scenarios.length) {
      const finalCorrect = results.filter(r => r.correct).length
      
      fetch(`${simulatorApiBase()}/api/training-score`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({ correctCount: finalCorrect, totalCount: scenarios.length }),
      }).catch(() => {})

      setGameState("result")
    } else {
      setCurrentIndex(prev => prev + 1)
      setSelectedAnswer(null)
      setShowExplanation(false)
    }
  }

  const score = results.filter(r => r.correct).length
  const total = scenarios.length
  const percentage = total > 0 ? Math.round((score / total) * 100) : 0

  // ── MENU SCREEN ──
  if (gameState === "menu") {
    return (
      <div className="p-8 space-y-8 animate-in fade-in duration-500" lang={language}>
        <div>
          <h1 className="text-2xl font-bold font-mono tracking-tight">
            {language === "en" ? <>Phishing <span className="text-primary">Simulator</span></> : <>Simulador de <span className="text-primary">Phishing</span></>}
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            {text("Treina a tua capacidade de identificar ligações perigosas ", "Practise identifying dangerous links ")}
          </p>
        </div>

        {/* Hero Card */}
        <div className="cyber-border rounded-xl p-8 text-center relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-cyber-cyan/5 pointer-events-none" />

          {/* Matrix guide */}
          <div className="flex items-center gap-4 text-left mb-6 p-4 rounded-xl bg-black/20 border border-border">
            <MatrixAvatar mood="guide" size="sm" />
            <p className="text-xs text-muted-foreground leading-relaxed">
              <span className="font-mono text-primary font-bold">MATRIX</span>: {text("Desconfia de domínios estranhos, falta de HTTPS e pedidos urgentes de login.", "Watch for unfamiliar domains, missing HTTPS and urgent sign-in requests.")}
            </p>
          </div>

          <div className="w-20 h-20 rounded-2xl bg-primary/10 border border-primary/30 flex items-center justify-center mx-auto mb-6">
            <Target className="w-10 h-10 text-primary" />
          </div>
          
          <h2 className="text-xl font-bold font-mono text-foreground mb-3">
            {text("Desafio de Identificação de Phishing ", "Phishing identification challenge ")}
          </h2>
          <p className="text-sm text-muted-foreground max-w-lg mx-auto mb-8 leading-relaxed">
            {text("Classifica seis endereços de exemplo como ", "Classify six example addresses as ")}
            <span className="text-cyber-green font-semibold">{text("seguros", "safe")}</span>
            {text(" ou ", " or ")}
            <span className="text-cyber-red font-semibold">{text("perigosos", "dangerous")}</span>.
            {" "}{text("Recebes uma explicação depois de cada resposta.", "You will see an explanation after each answer.")}
          </p>

          <button
            onClick={startGame}
            className="px-8 py-3 bg-primary text-primary-foreground font-mono text-sm rounded-lg hover:bg-primary/90 transition-all cyber-glow inline-flex items-center gap-2"
          >
            <Sparkles className="w-4 h-4" />
            {text("Iniciar Desafio ", "Start challenge ")}
          </button>

          <div className="grid grid-cols-3 gap-4 mt-8 max-w-sm mx-auto">
            <div className="text-center">
              <div className="text-2xl font-bold font-mono text-primary">6</div>
              <div className="text-[10px] font-mono text-muted-foreground uppercase">{text("Cenários", "Scenarios")}</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold font-mono text-cyber-yellow">~3min</div>
              <div className="text-[10px] font-mono text-muted-foreground uppercase">{text("Duração", "Duration")}</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold font-mono text-cyber-green">{text("Educativo", "Educational")}</div>
              <div className="text-[10px] font-mono text-muted-foreground uppercase">{text("Objetivo", "Purpose")}</div>
            </div>
          </div>
        </div>

        {/* Past Scores */}
        {pastScores.length > 0 && (
          <div className="cyber-border rounded-xl p-6">
            <h3 className="font-mono font-semibold text-foreground flex items-center gap-2 mb-4">
              <Trophy className="w-4 h-4 text-cyber-yellow" />
              {text("Os teus resultados anteriores ", "Previous results ")}
            </h3>
            <div className="space-y-2">
              {pastScores.map((s, i) => (
                <div key={i} className="flex items-center justify-between p-3 bg-secondary/30 rounded-lg">
                  <div className="flex items-center gap-3">
                    <div className={cn(
                      "w-8 h-8 rounded-lg flex items-center justify-center border",
                      s.score >= 80 ? "bg-cyber-green/10 border-cyber-green/30" : s.score >= 50 ? "bg-cyber-yellow/10 border-cyber-yellow/30" : "bg-cyber-red/10 border-cyber-red/30"
                    )}>
                      <Star className={cn("w-4 h-4", s.score >= 80 ? "text-cyber-green" : s.score >= 50 ? "text-cyber-yellow" : "text-cyber-red")} />
                    </div>
                    <span className="text-xs font-mono text-muted-foreground">
                      {new Date(s.completedAt).toLocaleDateString(language)}
                    </span>
                  </div>
                  <span className={cn(
                    "text-lg font-bold font-mono",
                    s.score >= 80 ? "text-cyber-green" : s.score >= 50 ? "text-cyber-yellow" : "text-cyber-red"
                  )}>
                    {s.score}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Info Card */}
        <div className="cyber-border rounded-xl p-6 bg-primary/5">
          <div className="flex items-start gap-4">
            <div className="w-10 h-10 rounded-lg bg-primary/20 border border-primary/30 flex items-center justify-center shrink-0">
              <Shield className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h4 className="font-mono font-semibold text-foreground mb-1">
                {text("Sobre o Simulador ", "About the simulator ")}
              </h4>
              <p className="text-sm text-muted-foreground leading-relaxed">
                {text("Este simulador educativo utiliza cenários reais de phishing para ensinar a identificar URLs maliciosas. Aprende a reconhecer domínios lookalike, falta de HTTPS, engenharia social e outros padrões de ataque. ", "This simulator teaches you to identify malicious URLs using phishing scenarios. Learn to recognise lookalike domains, missing HTTPS, social engineering and other patterns. ")}
              </p>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // ── PLAYING SCREEN ──
  if (gameState === "playing") {
    const scenario = scenarios[currentIndex]
    const copy = trainingScenarioCopy(scenario, language);
    const isCorrect = selectedAnswer 
      ? (selectedAnswer === "safe" && scenario.isSafe) || (selectedAnswer === "dangerous" && !scenario.isSafe)
      : null

    return (
      <div lang={language} className="p-8 space-y-8 animate-in fade-in duration-300">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold font-mono tracking-tight">
              {text("Cenário ", "Scenario ")}<span className="text-primary">{currentIndex + 1}/{scenarios.length}</span>
            </h1>
            <p className="text-muted-foreground text-sm mt-1">
              {text("Analisa o URL e decide se é seguro ou perigoso ", "Review the URL and decide whether it is safe or dangerous ")}
            </p>
          </div>
          
          {/* Progress */}
          <div className="flex items-center gap-3">
            <div className="flex gap-1.5">
              {scenarios.map((_, i) => (
                <div 
                  key={i}
                  className={cn(
                    "w-3 h-3 rounded-full transition-all",
                    i < currentIndex ? (results[i]?.correct ? "bg-cyber-green" : "bg-cyber-red") :
                    i === currentIndex ? "bg-primary cyber-pulse" : "bg-secondary"
                  )}
                />
              ))}
            </div>
            <span className="text-sm font-mono text-muted-foreground tabular-nums">
              {placarCenarios(score, scenarios.length)}
            </span>
          </div>
        </div>

        {/* URL Card */}
        <div className={cn(
          "cyber-border rounded-xl p-8 transition-all relative overflow-hidden",
          selectedAnswer && (isCorrect ? "border-cyber-green/50" : "border-cyber-red/50")
        )}>
          {/* Result overlay */}
          {selectedAnswer && (
            <div className={cn(
              "absolute top-0 left-0 right-0 h-1",
              isCorrect ? "bg-cyber-green" : "bg-cyber-red"
            )} />
          )}

          <div className="flex items-start gap-4 mb-6">
            <div className={cn(
              "w-12 h-12 rounded-xl flex items-center justify-center border",
              selectedAnswer 
                ? isCorrect ? "bg-cyber-green/10 border-cyber-green/30" : "bg-cyber-red/10 border-cyber-red/30"
                : "bg-primary/10 border-primary/30"
            )}>
              <ExternalLink className={cn(
                "w-6 h-6",
                selectedAnswer 
                  ? isCorrect ? "text-cyber-green" : "text-cyber-red"
                  : "text-primary"
              )} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-2">{text("URL para Analisar", "URL to review")}</div>
              <div className="p-3 bg-black/30 rounded-lg border border-border/50 overflow-x-auto">
                <code className="text-sm font-mono text-foreground break-all">{scenario.url}</code>
              </div>
            </div>
          </div>

          <p className="text-sm text-foreground leading-relaxed mb-6 pl-16">
            {copy.description}
          </p>

          {/* Answer Buttons */}
          {!selectedAnswer && (
            <div className="grid grid-cols-2 gap-4 pl-16">
              <button
                onClick={() => handleAnswer("safe")}
                className="p-4 rounded-xl border-2 border-cyber-green/30 bg-cyber-green/5 hover:bg-cyber-green/10 hover:border-cyber-green/60 transition-all group"
              >
                <div className="flex items-center justify-center gap-3">
                  <CheckCircle2 className="w-6 h-6 text-cyber-green group-hover:scale-110 transition-transform" />
                  <span className="font-mono font-semibold text-cyber-green">{text("SEGURO", "SAFE")}</span>
                </div>
              </button>
              
              <button
                onClick={() => handleAnswer("dangerous")}
                className="p-4 rounded-xl border-2 border-cyber-red/30 bg-cyber-red/5 hover:bg-cyber-red/10 hover:border-cyber-red/60 transition-all group"
              >
                <div className="flex items-center justify-center gap-3">
                  <XCircle className="w-6 h-6 text-cyber-red group-hover:scale-110 transition-transform" />
                  <span className="font-mono font-semibold text-cyber-red">{text("PERIGOSO", "DANGEROUS")}</span>
                </div>
              </button>
            </div>
          )}

          {/* Result Feedback */}
          {selectedAnswer && (
            <div className={cn(
              "ml-16 p-4 rounded-xl border animate-in fade-in slide-in-from-bottom-4 duration-500",
              isCorrect ? "bg-cyber-green/5 border-cyber-green/30" : "bg-cyber-red/5 border-cyber-red/30"
            )}>
              <div className="flex items-center gap-2 mb-2">
                {isCorrect ? (
                  <CheckCircle2 className="w-5 h-5 text-cyber-green" />
                ) : (
                  <XCircle className="w-5 h-5 text-cyber-red" />
                )}
                <span className={cn(
                  "font-mono font-bold text-sm",
                  isCorrect ? "text-cyber-green" : "text-cyber-red"
                )}>
                  {isCorrect ? text("Correto!", "Correct!") : text("Incorreto!", "Incorrect!")}
                </span>
                <span className="text-xs font-mono text-muted-foreground ml-2">
                  {text("Este site é ", "This site is ")}{scenario.isSafe ? text("SEGURO", "SAFE") : text("PERIGOSO", "DANGEROUS")}
                </span>
              </div>
              
              {showExplanation && (
                <p className="text-sm text-muted-foreground leading-relaxed mt-2 animate-in fade-in duration-300">
                  {copy.explanation}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Next Button */}
        {selectedAnswer && showExplanation && (
          <div className="flex justify-end animate-in fade-in slide-in-from-bottom-2 duration-300">
            <button
              onClick={nextScenario}
              className="flex items-center gap-2 px-6 py-3 bg-primary text-primary-foreground font-mono text-sm rounded-lg hover:bg-primary/90 transition-all cyber-glow"
            >
              {currentIndex + 1 >= scenarios.length ? text("Ver Resultado", "View result") : text("Próximo Cenário", "Next scenario")}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    )
  }

  // ── RESULT SCREEN ──
  return (
    <div lang={language} className="p-8 space-y-8 animate-in fade-in duration-500">
      <div>
        <h1 className="text-2xl font-bold font-mono tracking-tight">
          {language === "en" ? <>Final <span className="text-primary">result</span></> : <>Resultado <span className="text-primary">final</span></>}
        </h1>
        <p className="text-muted-foreground text-sm mt-1">
          {text("Vê como te saíste no desafio de phishing ", "Review your phishing challenge results ")}
        </p>
      </div>

      {/* Score Card */}
      <div className="cyber-border rounded-xl p-8 text-center relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-cyber-cyan/5 pointer-events-none" />
        
        <div className={cn(
          "w-24 h-24 rounded-full flex items-center justify-center mx-auto mb-6 border-4",
          percentage >= 80 ? "border-cyber-green bg-cyber-green/10" : 
          percentage >= 50 ? "border-cyber-yellow bg-cyber-yellow/10" : 
          "border-cyber-red bg-cyber-red/10"
        )}>
          <span className={cn(
            "text-3xl font-bold font-mono",
            percentage >= 80 ? "text-cyber-green" : percentage >= 50 ? "text-cyber-yellow" : "text-cyber-red"
          )}>
            {percentage}%
          </span>
        </div>
        
        <h2 className="text-xl font-bold font-mono text-foreground mb-2">
          {percentage >= 80 ? text("Excelente! 🎉", "Excellent! 🎉") : percentage >= 50 ? text("Bom trabalho! 👍", "Well done! 👍") : text("Continua a praticar 💪", "Keep practising 💪")}
        </h2>
        <p className="text-sm text-muted-foreground mb-6">
          {text("Acertaste ", "You answered ")}<span className="text-primary font-bold">{score}</span>{text(" de ", " of ")}<span className="text-primary font-bold">{total}</span>{text(" cenários.", " scenarios correctly.")}
        </p>

        {/* Score Bar */}
        <div className="max-w-xs mx-auto">
          <div className="h-3 bg-secondary rounded-full overflow-hidden">
            <div 
              className={cn(
                "h-full transition-all duration-1000 progress-glow",
                percentage >= 80 ? "bg-cyber-green" : percentage >= 50 ? "bg-cyber-yellow" : "bg-cyber-red"
              )}
              style={{ width: `${percentage}%` }}
            />
          </div>
        </div>
      </div>

      {/* Detailed Results */}
      <div className="cyber-border rounded-xl p-6">
        <h3 className="font-mono font-semibold text-foreground mb-4 flex items-center gap-2">
          <Target className="w-4 h-4 text-primary" />
          {text("Detalhes por Cenário ", "Scenario details ")}
        </h3>
        <div className="space-y-3">
          {results.map((r, i) => (
            <div key={i} className={cn(
              "p-4 rounded-lg border transition-colors",
              r.correct ? "bg-cyber-green/5 border-cyber-green/20" : "bg-cyber-red/5 border-cyber-red/20"
            )}>
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-3 flex-1 min-w-0">
                  {r.correct ? (
                    <CheckCircle2 className="w-5 h-5 text-cyber-green shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-5 h-5 text-cyber-red shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <code className="text-xs font-mono text-foreground break-all block">{r.scenario.url}</code>
                    <p className="text-[11px] text-muted-foreground mt-1">{trainingScenarioCopy(r.scenario, language).explanation}</p>
                  </div>
                </div>
                <span className={cn(
                  "text-[10px] font-mono uppercase px-2 py-1 rounded shrink-0",
                  r.scenario.isSafe ? "bg-cyber-green/10 text-cyber-green" : "bg-cyber-red/10 text-cyber-red"
                )}>
                  {r.scenario.isSafe ? text("Seguro", "Safe") : text("Perigoso", "Dangerous")}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center justify-center gap-4">
        <button
          onClick={() => setGameState("menu")}
          className="flex items-center gap-2 px-6 py-3 bg-secondary text-foreground font-mono text-sm rounded-lg hover:bg-secondary/80 transition-all"
        >
          <RotateCcw className="w-4 h-4" />
          {text("Voltar ao Menu ", "Back to menu ")}
        </button>
        <button
          onClick={startGame}
          className="flex items-center gap-2 px-6 py-3 bg-primary text-primary-foreground font-mono text-sm rounded-lg hover:bg-primary/90 transition-all cyber-glow"
        >
          <Sparkles className="w-4 h-4" />
          {text("Jogar Novamente ", "Play again ")}
        </button>
      </div>
    </div>
  )
}
