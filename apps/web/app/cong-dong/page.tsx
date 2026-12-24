"use client";
import { useState, useEffect, type FormEvent } from "react";
import { SiteHeader } from "../chrome";
import { useAccount } from "../account";
import "./community.css";

const topicLabels: Record<string, string> = {
  architecture: "Kiến trúc",
  art: "Nghệ thuật",
  cafe: "Cà phê",
  culture: "Văn hóa",
  entertainment: "Giải trí",
  family: "Gia đình",
  food: "Ẩm thực",
  history: "Lịch sử",
  local_life: "Đời sống địa phương",
  music: "Âm nhạc",
  nature: "Thiên nhiên",
  nightlife: "Về đêm",
  photography: "Chụp ảnh",
  religion: "Tôn giáo",
  shopping: "Mua sắm",
  street_food: "Ẩm thực đường phố",
  view: "Ngắm cảnh",
};

type Entry = { id: string; body: string; author: string };
type Feed = {
  alias: string;
  role: string;
  topics: string[];
  tags: string[];
  matches: { alias: string; score: number }[];
  reports: { alias: string; total: number }[];
  pending: Entry[];
  posts: (Entry & { ad: boolean; likes: number; liked: boolean; comments: Entry[] })[];
};
async function request(body: object): Promise<Feed> {
  const response = await fetch("/planner/community", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw Error();
  return response.json();
}
export default function Community() {
  const { user, open } = useAccount();
  return (
    <>
      <SiteHeader />
      <main className="shell community" id="main">
        <h1>Cộng đồng</h1>
        {user?.verified ? (
          <Board key={user.id} />
        ) : (
          <button type="button" onClick={() => open(user ? "account" : "login")}>
            Đăng nhập và xác thực để tham gia
          </button>
        )}
      </main>
    </>
  );
}
function Board() {
  const [feed, setFeed] = useState<Feed>();
  const [busy, setBusy] = useState(true);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    let active = true;
    request({})
      .then((data) => {
        if (active) setFeed(data);
      })
      .catch(() => {
        if (active) setNotice("Chưa tải được bảng tin.");
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, []);
  async function send(body: object) {
    setBusy(true);
    try {
      setFeed(await request(body));
      setNotice("report" in body ? "Đã gửi báo cáo đến quản trị viên." : "Đã cập nhật.");
      return true;
    } catch {
      setNotice("Không thể cập nhật. Hãy kiểm tra quyền và thử lại.");
      return false;
    } finally {
      setBusy(false);
    }
  }
  function compose(label: string, key: string, extra: object = {}) {
    async function submit(event: FormEvent<HTMLFormElement>) {
      event.preventDefault();
      const form = event.currentTarget;
      const text = new FormData(form).get("body");
      if (await send({ ...extra, [key]: text })) form.reset();
    }
    return (
      <form onSubmit={submit}>
        <input required maxLength={500} name="body" aria-label={label} placeholder={label} />
        <button type="submit">Gửi</button>
      </form>
    );
  }
  if (!feed) return <output>{notice || "Đang tải…"}</output>;
  const alias = (id: string) => (id === feed.alias ? "Bạn" : `Khách · ${id.slice(0, 8)}`);
  function controls(id: string) {
    return (
      id !== feed?.alias && (
        <>
          <button type="button" onClick={() => send({ report: id })}>
            Báo cáo
          </button>
          <button type="button" onClick={() => send({ block: id })}>
            Chặn
          </button>
        </>
      )
    );
  }
  return (
    <fieldset disabled={busy}>
      <output>{notice}</output>
      <section>
        <h2>Bạn đồng hành</h2>
        <p>
          Chọn sở thích để tham gia ghép đôi. Điểm AI dựa trên độ tương đồng cosine giữa hai danh
          sách sở thích. Người khác chỉ thấy biệt danh và điểm.
        </p>
        <form
          key={feed.tags.join(",")}
          onSubmit={(event) => {
            event.preventDefault();
            send({ tags: new FormData(event.currentTarget).getAll("tag") });
          }}
        >
          {feed.topics.map((tag) => (
            <label key={tag}>
              <input
                type="checkbox"
                name="tag"
                value={tag}
                defaultChecked={feed.tags.includes(tag)}
              />{" "}
              {topicLabels[tag] ?? tag}
            </label>
          ))}
          <button type="submit">{feed.tags.length ? "Lưu sở thích" : "Tham gia ghép đôi"}</button>
          {feed.tags.length > 0 && (
            <button type="button" onClick={() => send({ tags: [] })}>
              Dừng ghép đôi
            </button>
          )}
        </form>
        {feed.matches.map((m) => (
          <div key={m.alias}>
            {alias(m.alias)} · Điểm AI {m.score}% {controls(m.alias)}
          </div>
        ))}
      </section>
      {feed.role === "business" && (
        <section>
          <h2>Quảng cáo</h2>
          {compose("Gửi quảng cáo chờ duyệt", "ad")}
        </section>
      )}
      {feed.pending.map((p) => (
        <article key={p.id}>
          Chờ duyệt · {p.body}{" "}
          {feed.role === "admin" && (
            <button type="button" onClick={() => send({ approve: p.id })}>
              Duyệt đăng
            </button>
          )}
        </article>
      ))}
      {feed.reports.map((r) => (
        <p key={r.alias}>
          {alias(r.alias)} · {r.total} báo cáo
        </p>
      ))}
      <section>
        <h2>Khoảnh khắc</h2>
        <p>Bài đăng và bình luận hiển thị cho thành viên. Đừng chia sẻ thông tin cá nhân.</p>
        {compose("Chia sẻ chuyến đi", "moment")}
      </section>
      {feed.posts.map((p) => (
        <article key={p.id}>
          <strong>
            {p.ad ? "Quảng cáo · " : ""}
            {alias(p.author)}
          </strong>
          <p>{p.body}</p>
          <button
            type="button"
            aria-pressed={p.liked}
            onClick={() => send({ post: p.id, like: !p.liked })}
          >
            {p.liked ? "Bỏ thích" : "Thích"} · {p.likes}
          </button>
          {controls(p.author)}
          {p.comments.map((c) => (
            <p key={c.id}>
              {alias(c.author)} · {c.body} {controls(c.author)}
            </p>
          ))}
          {compose("Bình luận", "comment", { post: p.id })}
        </article>
      ))}
    </fieldset>
  );
}
