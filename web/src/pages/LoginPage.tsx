import { useState } from "react";

type Mode = "login" | "register" | "admin";

type Props = {
  productCount: number;
  error: string;
  loading?: boolean;
  onLogin: (email: string, password: string) => void;
  onRegister: (input: {
    email: string;
    name: string;
    phone: string;
  }) => void;
  onAdmin: (password: string) => void;
};

export function LoginPage({
  productCount,
  error,
  loading,
  onLogin,
  onRegister,
  onAdmin,
}: Props) {
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [adminPassword, setAdminPassword] = useState("");

  return (
    <main className="login">
      <div className="login__atmosphere" aria-hidden />
      <div className="login__panel">
        <p className="brand">물품 다이어트</p>
        <h1>팔 것만 남기고 쳐내기</h1>
        <p className="lede">
          상품 {productCount}개를 시리즈 단위로 선택 · 보류 · 숨김합니다.
          아이디는 발주 이메일, 비밀번호는 전화번호 뒷 4자리입니다.
        </p>

        <div className="tabs login-tabs">
          <button
            type="button"
            className={mode === "login" ? "tab tab--on" : "tab"}
            onClick={() => setMode("login")}
          >
            로그인
          </button>
          <button
            type="button"
            className={mode === "register" ? "tab tab--on" : "tab"}
            onClick={() => setMode("register")}
          >
            가입
          </button>
          <button
            type="button"
            className={mode === "admin" ? "tab tab--on" : "tab"}
            onClick={() => setMode("admin")}
          >
            관리자
          </button>
        </div>

        {mode === "login" && (
          <div className="login-form">
            <label className="field">
              <span>아이디 (발주 이메일)</span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="order@example.com"
                autoFocus
              />
            </label>
            <label className="field">
              <span>비밀번호 (전화번호 뒷 4자리)</span>
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={password}
                onChange={(e) =>
                  setPassword(e.target.value.replace(/\D/g, "").slice(0, 4))
                }
                placeholder="1234"
                onKeyDown={(e) => {
                  if (e.key === "Enter") onLogin(email, password);
                }}
              />
            </label>
            <button
              type="button"
              className="btn btn--primary"
              disabled={loading}
              onClick={() => onLogin(email, password)}
            >
              {loading ? "확인 중…" : "로그인"}
            </button>
          </div>
        )}

        {mode === "register" && (
          <div className="login-form">
            <label className="field">
              <span>셀러 이름</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="예: 김셀러"
                autoFocus
              />
            </label>
            <label className="field">
              <span>아이디 (발주 이메일)</span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="order@example.com"
              />
            </label>
            <label className="field">
              <span>전화번호</span>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="010-1234-5678"
              />
            </label>
            <p className="field-hint">
              비밀번호는 전화번호 뒷 4자리로 자동 설정됩니다.
              {phone.replace(/\D/g, "").length >= 4
                ? ` (현재: ${phone.replace(/\D/g, "").slice(-4)})`
                : ""}
            </p>
            <button
              type="button"
              className="btn btn--primary"
              disabled={loading}
              onClick={() => onRegister({ email, name, phone })}
            >
              {loading ? "가입 중…" : "가입하고 시작"}
            </button>
          </div>
        )}

        {mode === "admin" && (
          <div className="login-form">
            <label className="field">
              <span>관리자 비밀번호</span>
              <input
                type="password"
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
                placeholder="관리자 비밀번호"
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === "Enter") onAdmin(adminPassword);
                }}
              />
            </label>
            <button
              type="button"
              className="btn btn--primary"
              disabled={loading}
              onClick={() => onAdmin(adminPassword)}
            >
              {loading ? "확인 중…" : "관리자 입장"}
            </button>
          </div>
        )}

        {error && <p className="msg msg--error">{error}</p>}
      </div>
    </main>
  );
}
