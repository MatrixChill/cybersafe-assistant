import { useState } from "react";
import { useAuth } from "../contexts/AuthContext";
import { useAppLanguage } from "../contexts/AppLanguageContext";
import { Mail, Lock, Eye, EyeOff, Loader2, ArrowRight, AlertCircle } from "lucide-react";
import { motion } from "framer-motion";
import { BrandLogo } from "../components/BrandLogo";
import { AppLanguageSelect } from "../components/AppLanguageSelect";
import type { AppLanguage } from "../lib/appLanguage";

interface LoginPageProps {
  onSwitchToRegister: () => void;
  onUseLocal?: () => void;
  onAuthenticated?: () => void;
}

export default function LoginPage({ onSwitchToRegister, onUseLocal, onAuthenticated }: LoginPageProps) {
  const { login } = useAuth();
  const { language, messages: { login: copy } } = useAppLanguage();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState<{ message: string; language: AppLanguage } | null>(null);
  const [sessionOnlyRetry, setSessionOnlyRetry] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    await submit(remember);
  }

  async function submit(keepSession: boolean) {
    if (isLoading) return;
    setError(null);
    setSessionOnlyRetry(false);
    setIsLoading(true);

    const result = await login({ email, password, remember: keepSession }, language);
    if (!result.success) {
      setError({ message: result.error ?? "", language });
      setSessionOnlyRetry(result.sessionOnlyRetry === true);
    } else onAuthenticated?.();
    setIsLoading(false);
  }

  return (
    <div className="auth-page" lang={language}>
      {/* Animated background elements */}
      <div className="auth-bg-gradient" />
      <div className="auth-bg-orb auth-bg-orb-1" />
      <div className="auth-bg-orb auth-bg-orb-2" />
      <div className="auth-bg-orb auth-bg-orb-3" />
      <div className="auth-grid-overlay" />

      <motion.div
        initial={{ opacity: 0, y: 30, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.6, ease: "easeOut" }}
        className="auth-card"
      >
        {/* Header */}
        <div className="auth-card-header">
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: 0.2, type: "spring", stiffness: 200 }}
            className="auth-logo"
          >
            <div className="auth-logo-icon">
              <BrandLogo size="md" />
              <div className="auth-logo-pulse" />
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
          >
            <h1 className="auth-title">
              CYBER<span className="text-primary">SAFE</span>
            </h1>
            <p className="auth-subtitle">{copy.title}</p>
          </motion.div>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="auth-form">
          {error !== null && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              className="auth-error" role="alert"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-[1px]" aria-hidden />
              <span className="min-w-0" lang={error.message ? error.language : language}>{error.message || copy.failed}</span>
            </motion.div>
          )}
          {sessionOnlyRetry && (
            <button type="button" className="auth-link" disabled={isLoading}
              onClick={() => { setRemember(false); void submit(false); }}>
              {copy.sessionOnly}
            </button>
          )}

          {/* Email */}
          <div className="auth-field">
            <label className="auth-label" htmlFor="login-email">{copy.email}</label>
            <div className="auth-input-wrapper">
              <Mail className="auth-input-icon" />
              <input
                id="login-email"
                type="email"
                placeholder="name@example.com"
                value={email}
                onChange={(e) => { setEmail(e.target.value); setSessionOnlyRetry(false); }}
                className="auth-input"
                required
                autoComplete="email"
              />
            </div>
          </div>

          {/* Password */}
          <div className="auth-field">
            <label className="auth-label" htmlFor="login-password">{copy.password}</label>
            <div className="auth-input-wrapper">
              <Lock className="auth-input-icon" />
              <input
                id="login-password"
                type={showPassword ? "text" : "password"}
                placeholder="••••••••"
                value={password}
                onChange={(e) => { setPassword(e.target.value); setSessionOnlyRetry(false); }}
                className="auth-input"
                required
                autoComplete="current-password"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="auth-input-action"
                aria-label={showPassword ? copy.hidePassword : copy.showPassword}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Remember me */}
          <div className="auth-options">
            <label className="auth-checkbox-label" htmlFor="login-remember">
              <input
                id="login-remember"
                type="checkbox"
                checked={remember}
                onChange={(e) => { setRemember(e.target.checked); setSessionOnlyRetry(false); }}
                className="auth-checkbox"
              />
              <span>{copy.remember}</span>
            </label>
          </div>
          <p className="text-xs text-muted-foreground">{copy.rememberHint}</p>

          {/* Submit */}
          <motion.button
            type="submit"
            disabled={isLoading}
            className="auth-submit"
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.98 }}
          >
            {isLoading ? (
              <Loader2 className="w-5 h-5 animate-spin" role="img" aria-label={copy.signingIn} />
            ) : (
              <>
                {copy.signIn}
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </motion.button>
        </form>

        {/* Footer */}
        <div className="auth-footer">
          <span>{copy.noAccount}</span>
          <button onClick={onSwitchToRegister} className="auth-link">
            {copy.createAccount}
          </button>
        </div>
        {onUseLocal && <button type="button" disabled={isLoading} onClick={onUseLocal} className="auth-link">{copy.continueLocal}</button>}
        <AppLanguageSelect />

        {/* Decorative bottom line */}
        <div className="auth-card-line" />
      </motion.div>

      {/* Bottom branding */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.8 }}
        className="auth-branding"
      >
        <BrandLogo size="sm" />
        <span>{copy.branding}</span>
      </motion.div>
    </div>
  );
}
