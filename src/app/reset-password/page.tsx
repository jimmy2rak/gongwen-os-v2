// ─── 重置密码页面（从邮件链接跳转到这里） ─────────
// 访问路径：/reset-password?token=xxx

"use client";

import { AuthPage, AuthSubmit, PasswordField } from "@/components/layout/AuthPage";

import { useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";


function ResetContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") || "";

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (password.length < 6) { setError("密码至少 6 位"); return; }
    if (password !== confirm) { setError("两次密码不一致"); return; }
    if (!token) { setError("重置链接无效"); return; }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const body = await res.json();
      if (!res.ok) { setError(body.error?.message || "重置失败"); return; }
      setSuccess(true);
    } catch {
      setError("网络错误，请稍后重试");
    } finally {
      setLoading(false);
    }
  };

  const title = success ? "密码已重置" : token ? "设置新密码" : "重置链接无效";
  return (
    <AuthPage title={title}>
      {success ? (
        <>
          <p role="status">密码已更新，请使用新密码登录。</p>
          <Link className="auth-primary" href="/login">去登录</Link>
        </>
      ) : (
        <>
          {token ? (
            <>
              <p>请设置至少 6 位的新密码，并再次输入以确认。</p>
              {error && <p role="alert">{error}</p>}
              <form onSubmit={handleSubmit}>
                <PasswordField id="new-password" label="新密码" value={password} onChange={setPassword} />
                <PasswordField id="confirm" label="确认密码" value={confirm} onChange={setConfirm} />
                <AuthSubmit disabled={loading}>{loading ? "重置中…" : "重置密码"}</AuthSubmit>
              </form>
            </>
          ) : (
            <>
              <p>当前地址缺少重置凭证。请打开邮件中的完整链接，或重新申请一封邮件。</p>
              <Link className="auth-primary" href="/login?tab=forgot">重新获取链接</Link>
            </>
          )}
          <div className="auth-switch"><Link href="/login">返回登录</Link></div>
        </>
      )}
    </AuthPage>
  );
}

export default function ResetPasswordPage() {
  return <Suspense fallback={<div className="auth-wait">加载中…</div>}><ResetContent /></Suspense>;
}
