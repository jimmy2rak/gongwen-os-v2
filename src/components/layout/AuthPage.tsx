"use client";

import { useState, type ReactNode } from "react";
import { BrandMark } from "./BrandMark";
import { InkLandscape } from "./InkLandscape";
import { Eye, ArrowRight } from "@/components/ui/icons";

export function AuthPage({ title, children, footer }: { title: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <main className="ink-auth">
      <div className="auth-cover">
        <InkLandscape />
        <div className="auth-name"><BrandMark size={46} /><span>公文 OS</span></div>
      </div>
      <section className="auth-panel">
        <div className="auth-form">
          <h1>{title}</h1>
          {children}
        </div>
        {footer}
      </section>
    </main>
  );
}

export function PasswordField({ label, id, value, onChange, current = false, action }: {
  label: string; id: string; value: string; onChange: (value: string) => void; current?: boolean; action?: ReactNode;
}) {
  const [shown, setShown] = useState(false);
  return (
    <div>
      <div className="auth-label"><label htmlFor={id}>{label}</label>{action}</div>
      <div className="auth-password">
        <input id={id} type={shown ? "text" : "password"} value={value} required
          autoComplete={current ? "current-password" : "new-password"}
          minLength={current ? undefined : 6} onChange={e => onChange(e.target.value)}
          placeholder={current ? "请输入密码" : id === "confirm" ? "再次输入新密码" : "至少 6 位"} />
        <button type="button" onClick={() => setShown(!shown)} aria-label={shown ? "隐藏密码" : "显示密码"}>
          <Eye size={18} />{shown && <i />}
        </button>
      </div>
    </div>
  );
}

export function AuthSubmit({children, disabled}: {children: ReactNode; disabled: boolean}) {
  return <button className="auth-primary" type="submit" disabled={disabled}>{children}<ArrowRight size={18} /></button>;
}
