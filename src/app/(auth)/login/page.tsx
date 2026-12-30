"use client";

import { AuthPage, AuthSubmit, PasswordField } from "@/components/layout/AuthPage";

import { useState, useEffect, useRef, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuthStore } from "@/stores/auth.store";
import { preloadAll } from "@/lib/preload-cache";


type LoginMode = "password" | "code";
// 密码模式下的子流程：登录 / 注册 / 找回密码
type SubFlow = "login" | "register" | "forgot";

// 仓库地址（底部「前往仓库」）
const REPO_URL = "https://github.com/jimmy2rak/gongwen-os-v2";

function AuthContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const redirectTo = searchParams.get("redirect") || "/";

  const [mode, setMode] = useState<LoginMode>("password");
  const [sub, setSub] = useState<SubFlow>(searchParams.get("tab") === "register" ? "register" : searchParams.get("tab") === "forgot" ? "forgot" : "login");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);

  // 密码登录
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  // 注册
  const [regName, setRegName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");

  // 验证码登录
  const [codeEmail, setCodeEmail] = useState("");
  const [codeValue, setCodeValue] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // 找回密码
  const [resetEmail, setResetEmail] = useState("");

  // 切换模式/子流程时清理提示
  useEffect(() => { setError(""); setSuccess(""); }, [mode, sub]);

  // 倒计时
  useEffect(() => {
    if (countdown > 0) {
      timerRef.current = setTimeout(() => setCountdown(countdown - 1), 1000);
    }
    return () => { if (timerRef.current) clearTimeout(timerRef.current); };
  }, [countdown]);

  // ── 密码登录 ──
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(""); setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      const body = await res.json();
      if (!res.ok) { setError(body.error?.message || "邮箱或密码错误"); return; }
      useAuthStore.getState().setUser(body.data);
      preloadAll(body.data.id).catch(() => {});
      router.push(redirectTo);
      router.refresh();
    } catch { setError("网络错误，请稍后重试"); }
    finally { setLoading(false); }
  };

  // ── 注册 ──
  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(""); setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: regName, email: regEmail, password: regPassword }),
      });
      const body = await res.json();
      if (!res.ok) { setError(body.error?.message || "注册失败"); return; }
      useAuthStore.getState().setUser(body.data);
      preloadAll(body.data.id).catch(() => {});
      router.push("/");
    } catch { setError("网络错误，请稍后重试"); }
    finally { setLoading(false); }
  };

  // ── 发送验证码 ──
  const handleSendCode = async () => {
    if (!codeEmail.trim()) { setError("请输入邮箱地址"); return; }
    setError(""); setSuccess("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/send-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: codeEmail.trim() }),
      });
      const body = await res.json();
      if (!res.ok) { setError(body.error?.message || "发送失败"); return; }
      setSuccess("验证码已发送到邮箱");
      setCodeSent(true);
      setCountdown(60);
    } catch { setError("网络错误，请稍后重试"); }
    finally { setLoading(false); }
  };

  // ── 验证码登录 ──
  const handleCodeLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!codeValue.trim()) { setError("请输入验证码"); return; }
    setError(""); setLoading(true);
    try {
      const res = await fetch("/api/auth/verify-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: codeEmail.trim(), code: codeValue.trim() }),
      });
      const body = await res.json();
      if (!res.ok) { setError(body.error?.message || "验证失败"); return; }
      useAuthStore.getState().setUser(body.data);
      preloadAll(body.data.id).catch(() => {});
      router.push(redirectTo);
      router.refresh();
    } catch { setError("网络错误，请稍后重试"); }
    finally { setLoading(false); }
  };

  // ── 找回密码 ──
  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(""); setSuccess("");
    if (!resetEmail.trim()) { setError("请输入邮箱地址"); return; }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: resetEmail.trim() }),
      });
      const body = await res.json();
      if (!res.ok) { setError(body.error?.message || "发送失败"); return; }
      setSuccess(body.message || "重置链接已发送到邮箱");
    } catch { setError("网络错误，请稍后重试"); }
    finally { setLoading(false); }
  };

  const title = sub === "register" ? "创建账号" : sub === "forgot" ? "找回密码" : "欢迎回来";
  return (
    <AuthPage title={title} footer={
          <a
            href={REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="auth-repo"
            title="前往 GitHub 仓库"
          >
            <svg viewBox="0 0 16 16" className="w-4 h-4 fill-current" fill="currentColor">
              <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/>
            </svg>
            <span>GitHub 仓库</span>
          </a>
    }>
      {sub === "login" && (
        <div className="auth-tabs" role="group" aria-label="登录方式">
          <button type="button" aria-pressed={mode === "password"} onClick={() => setMode("password")}>密码登录</button>
          <button type="button" aria-pressed={mode === "code"} onClick={() => setMode("code")}>验证码登录</button>
        </div>
      )}
      {sub === "forgot" && <p>请输入注册邮箱，接收密码重置链接。</p>}
      {sub === "register" && <p>注册后即可进入公文写作工作台。</p>}
      {error && <p role="alert">{error}</p>}
      {success && <p role="status">{success}</p>}

      {sub === "login" && mode === "password" && (
        <form onSubmit={handleLogin}>
          <div>
            <label htmlFor="email">邮箱</label>
            <input id="email" type="email" autoComplete="username" value={loginEmail}
              onChange={e => setLoginEmail(e.target.value)} placeholder="请输入邮箱地址" required />
          </div>
          <PasswordField id="password" label="密码" current value={loginPassword} onChange={setLoginPassword}
            action={<button type="button" onClick={() => { setResetEmail(loginEmail); setSub("forgot"); }}>忘记密码？</button>} />
          <AuthSubmit disabled={loading}>{loading ? "登录中…" : "登录"}</AuthSubmit>
        </form>
      )}
      {sub === "login" && mode === "code" && (
        <form onSubmit={handleCodeLogin}>
          <div>
            <label htmlFor="code-email">邮箱</label>
            <div className="auth-code">
              <input id="code-email" type="email" autoComplete="email" value={codeEmail}
                onChange={e => setCodeEmail(e.target.value)} placeholder="请输入邮箱地址" required disabled={codeSent && countdown > 0} />
              <button type="button" onClick={handleSendCode} disabled={loading || countdown > 0}>
                {countdown > 0 ? `${countdown} 秒` : codeSent ? "重新发送" : "发送验证码"}
              </button>
            </div>
          </div>
          <div>
            <label htmlFor="code">验证码</label>
            <input id="code" type="text" value={codeValue} onChange={e => setCodeValue(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="输入 6 位验证码" required maxLength={6} inputMode="numeric" autoComplete="one-time-code" />
          </div>
          <AuthSubmit disabled={loading || !codeSent}>{loading ? "验证中…" : "登录"}</AuthSubmit>
          <p>验证码 10 分钟内有效，也可点击邮件中的链接登录。</p>
        </form>
      )}
      {sub === "register" && (
        <form onSubmit={handleRegister}>
          <div>
            <label htmlFor="nickname">昵称</label>
            <input id="nickname" type="text" autoComplete="nickname" value={regName} onChange={e => setRegName(e.target.value)} placeholder="选填" />
          </div>
          <div>
            <label htmlFor="reg-email">邮箱</label>
            <input id="reg-email" type="email" autoComplete="email" value={regEmail} onChange={e => setRegEmail(e.target.value)} placeholder="请输入邮箱地址" required />
          </div>
          <PasswordField id="reg-password" label="密码" value={regPassword} onChange={setRegPassword} />
          <AuthSubmit disabled={loading}>{loading ? "注册中…" : "注册"}</AuthSubmit>
        </form>
      )}
      {sub === "forgot" && (
        <form onSubmit={handleForgot}>
          <div>
            <label htmlFor="reset-email">注册邮箱</label>
            <input id="reset-email" type="email" autoComplete="email" value={resetEmail}
              onChange={e => setResetEmail(e.target.value)} placeholder="请输入邮箱地址" required />
          </div>
          <AuthSubmit disabled={loading}>{loading ? "发送中…" : "发送重置链接"}</AuthSubmit>
        </form>
      )}
      <div className="auth-switch">
        {sub === "login"
          ? <>还没有账号？<button type="button" onClick={() => { setMode("password"); setSub("register"); }}>立即注册</button></>
          : <button type="button" onClick={() => setSub("login")}>返回登录</button>}
      </div>
    </AuthPage>
  );
}

export default function LoginPage() {
  return <Suspense fallback={<div className="auth-wait">加载中…</div>}><AuthContent /></Suspense>;
}
