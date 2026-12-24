"use client";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { Icon } from "./ui-icon";

type Account = { id: string; email: string; verified: boolean; sent?: boolean };
type Mode = "login" | "register" | "account" | "forgot" | "reset" | "verify" | "sent";
const titles = {
  login: "Đăng nhập",
  register: "Tạo tài khoản",
  account: "Tài khoản của bạn",
  forgot: "Quên mật khẩu?",
  reset: "Đặt lại mật khẩu",
  verify: "Xác thực email",
  sent: "Kiểm tra hộp thư",
};
type Auth = { user: Account | null | undefined; open: (mode: Mode) => void; offline: boolean };
const Context = createContext<Auth | undefined>(undefined);
export function useAccount() {
  const value = useContext(Context);
  if (!value) throw new Error("Missing account provider");
  return value;
}
const lengthHint = "8 đến 128 ký tự";
const messages: Record<string, string> = {
  EMAIL: "Nhập địa chỉ email hợp lệ.",
  PASSWORD: `Mật khẩu mới phải có từ ${lengthHint}.`,
  LINK: "Liên kết không hợp lệ, đã hết hạn hoặc đã được dùng. Hãy kiểm tra tài khoản và mở thư mới nhất.",
  SESSION: "Phiên đã hết hạn. Vui lòng đăng nhập lại.",
  MAIL: "Chưa gửi được thư xác thực. Vui lòng thử gửi lại.",
  CREDENTIALS: `Nhập email hợp lệ và mật khẩu từ ${lengthHint}.`,
  INVALID: "Email hoặc mật khẩu chưa đúng.",
  DUPLICATE: "Email này đã được đăng ký. Hãy đăng nhập.",
  LIMIT: "Bạn đã thử nhiều lần. Vui lòng chờ một phút rồi thử lại.",
  OVERLOADED: "Máy chủ đang bận. Vui lòng thử lại sau vài giây.",
  OFFLINE: "Chưa kết nối được với máy chủ. Vui lòng thử lại.",
};
async function request(action: string, body: object = {}) {
  const response = await fetch(`/planner/${action}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (action === "me" && response.status === 401) return null;
  const result = await response.json();
  if (!response.ok) throw new Error(result.errors?.[0] ?? "OFFLINE");
  if (result.ok === true) return null;
  if (typeof result.id !== "string" || typeof result.email !== "string") throw new Error("OFFLINE");
  return result as Account;
}

export function AccountProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Account | null>();
  const [offline, setOffline] = useState(false);
  const [mode, setMode] = useState<Mode>();
  const [pending, setPending] = useState<"submit" | "resend">();
  const busy = !!pending;
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [switching, setSwitching] = useState(false);
  const link = useRef("");
  const dialog = useRef<HTMLDialogElement>(null);
  const version = useRef(0);
  const channel = useRef<BroadcastChannel | null>(null);
  useEffect(() => {
    function refresh() {
      const current = ++version.current;
      request("me")
        .then((account) => {
          if (current !== version.current) return;
          setUser(account);
          if (account?.verified) {
            setMode((current) => (current === "sent" ? undefined : current));
            setNotice("");
          } else if (!account) {
            setMode((current) => (current === "account" ? undefined : current));
          }
          setOffline(false);
        })
        .catch(() => {
          if (current !== version.current) return;
          setOffline(true);
          setUser(null);
          setMode((current) => (current === "account" ? undefined : current));
        });
    }
    // Strict Mode can mount, clean up and remount before the first request.
    const initial = window.setTimeout(refresh, 0);
    function onPageShow(event: PageTransitionEvent) {
      if (event.persisted) refresh();
    }
    function readLink() {
      const match = /^#(verify|reset)=([^&]*)$/.exec(window.location.hash);
      if (!match) return;
      link.current = match[2] ?? "";
      setSwitching(false);
      window.history.replaceState(
        window.history.state,
        "",
        window.location.pathname + window.location.search,
      );
      setError("");
      setNotice("");
      setMode(match[1] === "verify" ? "verify" : "reset");
    }
    readLink();
    window.addEventListener("hashchange", readLink);
    if (typeof BroadcastChannel !== "undefined") {
      channel.current = new BroadcastChannel("atp-account");
      channel.current.onmessage = refresh;
    }
    window.addEventListener("atp-expired", refresh);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      version.current++;
      window.clearTimeout(initial);
      channel.current?.close();
      window.removeEventListener("hashchange", readLink);
      window.removeEventListener("atp-expired", refresh);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, []);
  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (mode && !el.open) el.showModal();
    else if (!mode && el.open) el.close();
  }, [mode]);
  function open(next: Mode) {
    setSwitching(false);
    setError("");
    setNotice("");
    link.current = "";
    setMode(next);
  }
  function setAccount(account: Account | null) {
    version.current++;
    setUser(account);
    setOffline(false);
    channel.current?.postMessage("refresh");
  }
  const verifying = mode === "verify";
  const register = mode === "register";
  const newPassword = register || mode === "reset";
  const signingIn = mode === "login" || (verifying && (!user || switching));
  const emailField = signingIn || register || mode === "forgot";
  const passwordField = signingIn || newPassword;
  const unverified = mode === "account" && user && !user.verified;
  const descriptions = {
    account: user?.email,
    login: "Xem nhóm và lịch đã lưu.",
    register: "Chúng tôi sẽ gửi liên kết xác thực đến email của bạn.",
    forgot: "Nhập email đã đăng ký để nhận liên kết đặt lại mật khẩu.",
    reset: "Chọn mật khẩu mới. Bạn sẽ cần đăng nhập lại trên mọi thiết bị.",
    verify:
      user && !switching
        ? `Xác nhận địa chỉ ${user.email} để bắt đầu lên lịch trình.`
        : "Đăng nhập bằng tài khoản nhận được thư để xác thực email.",
    sent: "Nếu email đã đăng ký, bạn sẽ nhận được liên kết đặt lại mật khẩu có hiệu lực trong 15 phút. Hãy kiểm tra cả thư rác.",
  };
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!mode || busy) return;
    const data = new FormData(event.currentTarget);
    const password = data.get("password");
    if (newPassword && password !== data.get("confirm")) {
      setError("Hai mật khẩu chưa khớp.");
      return;
    }
    setPending("submit");
    setError("");
    setNotice("");
    try {
      const email = data.get("email");
      if (mode === "forgot") {
        await request("forgot-password", { email });
        open("sent");
      } else if (mode === "sent") {
        open("login");
      } else if (mode === "reset") {
        await request("reset-password", { token: link.current, password });
        setAccount(await request("me"));
        open("login");
        setNotice("Đã đổi mật khẩu. Hãy đăng nhập bằng mật khẩu mới.");
      } else if (verifying) {
        if (signingIn) {
          setAccount(await request("login", { email, password }));
          setSwitching(false);
        }
        await request("verify-email", { token: link.current });
        setAccount(await request("me"));
        open("account");
        setNotice("Đã xác thực email. Bạn có thể tạo chuyến đi ngay.");
      } else if (mode === "account") {
        setAccount(await request("logout"));
        setMode(undefined);
      } else {
        const account = await request(mode, { email, password });
        setAccount(account);
        if (account && !account.verified) {
          open("account");
          if (account.sent === false) setError(messages.MAIL ?? "");
          else if (register)
            setNotice("Đã gửi thư xác thực. Mở liên kết trong thư trong vòng 24 giờ.");
        } else setMode(undefined);
      }
    } catch (e) {
      setError((e instanceof Error && messages[e.message]) || messages.OFFLINE || "Lỗi kết nối.");
    } finally {
      setPending(undefined);
    }
  }
  async function resend() {
    setPending("resend");
    setError("");
    setNotice("");
    try {
      await request("resend-verification");
      setAccount(await request("me"));
      setNotice("Đã gửi lại thư xác thực. Hãy mở liên kết trong thư mới nhất.");
    } catch (e) {
      setError((e instanceof Error && messages[e.message]) || "Chưa gửi được thư. Hãy thử lại.");
    } finally {
      setPending(undefined);
    }
  }
  const actions = {
    account: "Đăng xuất",
    login: "Đăng nhập",
    register: "Đăng ký",
    forgot: "Gửi liên kết",
    reset: "Lưu mật khẩu mới",
    verify: signingIn ? "Đăng nhập và xác thực" : "Xác thực email",
    sent: "Về đăng nhập",
  };
  return (
    <Context.Provider value={{ user, open, offline }}>
      {children}
      <dialog
        className="account-dialog"
        ref={dialog}
        onMouseDown={(e) => {
          if (e.target === dialog.current && !busy) setMode(undefined);
        }}
        onClose={() => {
          if (!mode) link.current = "";
        }}
        aria-labelledby="account-title"
        onCancel={(e) => {
          if (busy) e.preventDefault();
          else setMode(undefined);
        }}
      >
        {mode && (
          <form method="post" onSubmit={submit}>
            <div className="account-top">
              <span>
                <Icon name="compass" /> AI Travel Planner
              </span>
              <button
                type="button"
                aria-label="Đóng"
                disabled={busy}
                onClick={() => setMode(undefined)}
              >
                <Icon name="close" />
              </button>
            </div>
            <div>
              <h2 id="account-title">{titles[mode]}</h2>
              <p>{descriptions[mode]}</p>
            </div>
            {emailField && (
              <label>
                Email
                <input
                  name="email"
                  type="email"
                  autoComplete="email"
                  maxLength={254}
                  required
                  placeholder="ban@example.com"
                />
              </label>
            )}
            {passwordField && (
              <>
                <label>
                  {mode === "reset" ? "Mật khẩu mới" : "Mật khẩu"}
                  <input
                    key={mode}
                    name="password"
                    type="password"
                    autoComplete={newPassword ? "new-password" : "current-password"}
                    minLength={8}
                    maxLength={128}
                    required
                    placeholder={lengthHint}
                  />
                </label>
                {newPassword && (
                  <label>
                    Nhập lại mật khẩu
                    <input
                      type="password"
                      name="confirm"
                      required
                      minLength={8}
                      maxLength={128}
                      autoComplete="new-password"
                    />
                  </label>
                )}
              </>
            )}
            {mode === "login" && (
              <button
                className="forgot-link"
                type="button"
                disabled={busy}
                onClick={() => open("forgot")}
              >
                Quên mật khẩu?
              </button>
            )}
            {mode === "account" && user && (
              <div className="verification-status">
                <Icon name="shield" />
                {user.verified
                  ? "Email đã xác thực"
                  : "Cần xác thực email để tạo chuyến đi hoặc tham gia nhóm."}
              </div>
            )}
            {notice && <output>{notice}</output>}
            {error && <p role="alert">{error}</p>}
            {verifying && user && !switching && (
              <div className="account-switch">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setSwitching(true);
                    setError("");
                  }}
                >
                  Đăng nhập bằng tài khoản khác
                </button>
              </div>
            )}
            {unverified && (
              <button type="button" className="button button-dark" disabled={busy} onClick={resend}>
                {pending === "resend" && <span className="spinner" aria-hidden="true" />}
                Gửi lại email xác thực
              </button>
            )}
            {mode === "account" && user?.verified && <a href="/da-di">Địa điểm của tôi</a>}
            {mode === "account" && user?.verified && (
              <button
                type="button"
                className="button button-dark"
                disabled={busy}
                onClick={() => setMode(undefined)}
              >
                Tiếp tục
              </button>
            )}
            <button
              type="submit"
              className={mode === "account" ? "button secondary" : "button button-dark"}
              disabled={busy || (verifying && user === undefined)}
            >
              {pending === "submit" && <span className="spinner" aria-hidden="true" />}
              {pending === "submit" ? "Đang xử lý…" : actions[mode]}
            </button>
            {(mode === "forgot" || mode === "reset" || (verifying && switching && user)) && (
              <div className="account-switch">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    if (verifying) {
                      setSwitching(false);
                      setError("");
                    } else open(mode === "reset" ? "forgot" : "login");
                  }}
                >
                  {mode === "reset"
                    ? "Yêu cầu liên kết mới"
                    : verifying && user
                      ? "Dùng tài khoản hiện tại"
                      : "Về đăng nhập"}
                </button>
              </div>
            )}
            {(register || mode === "login") && (
              <div className="account-switch">
                {register ? "Đã có tài khoản?" : "Chưa có tài khoản?"}{" "}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => open(register ? "login" : "register")}
                >
                  {register ? "Đăng nhập" : "Đăng ký"}
                </button>
              </div>
            )}
          </form>
        )}
      </dialog>
    </Context.Provider>
  );
}

export function AccountButton() {
  const { user, open } = useAccount();
  return (
    <button
      type="button"
      className="account-button"
      aria-label={user ? "Tài khoản" : "Đăng nhập"}
      title={user ? "Tài khoản" : "Đăng nhập"}
      disabled={user === undefined}
      aria-haspopup="dialog"
      onClick={() => open(user ? "account" : "login")}
    >
      {user === undefined ? (
        <span className="spinner" aria-hidden="true" />
      ) : (
        <Icon name={user ? "person" : "enter"} />
      )}
      <span className="account-label">{user ? "Tài khoản" : "Đăng nhập"}</span>
    </button>
  );
}
export function LoginPrompt() {
  const { open, offline, user } = useAccount();
  if (user === undefined)
    return (
      <section className="trip-form single-column">
        <output className="loading-line">
          <span className="spinner spinner-md" aria-hidden="true" />
          Đang kiểm tra tài khoản…
        </output>
      </section>
    );
  if (user)
    return (
      <section className="trip-form single-column">
        <h2>Xác thực email để lên lịch trình</h2>
        <p>
          Mở liên kết trong thư gửi đến {user.email}. Sau khi xác thực, bạn có thể tiếp tục tại đây.
        </p>
        <button className="button button-dark" type="button" onClick={() => open("account")}>
          Mở tài khoản
        </button>
      </section>
    );
  return (
    <section className="trip-form single-column">
      <h2>Đăng nhập để lên lịch trình</h2>
      <p>
        {offline
          ? messages.OFFLINE
          : "Tài khoản giúp bạn lưu lịch trình, đặt hạn mức và tham gia nhóm."}
      </p>
      <div className="actions">
        <button type="button" className="button button-dark" onClick={() => open("login")}>
          Đăng nhập
        </button>
        <button type="button" className="button secondary" onClick={() => open("register")}>
          Đăng ký
        </button>
      </div>
    </section>
  );
}
