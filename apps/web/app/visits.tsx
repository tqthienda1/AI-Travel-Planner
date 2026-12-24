"use client";
import { useEffect, useState } from "react";
import { useAccount } from "./account";
type Stop = { place: string; name: string; lat: number; lon: number };
type Visit = { place: string; wish: boolean; visited: boolean; stars: number | null };
async function call(data: object): Promise<Visit[]> {
  const response = await fetch("/planner/visits", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error();
  return response.json();
}
export function Visits({ places, detail = false }: { places: Stop[]; detail?: boolean }) {
  const { user, open } = useAccount();
  if (!user?.verified)
    return (
      <button
        type="button"
        className="button button-dark"
        onClick={() => open(user ? "account" : "login")}
      >
        Đăng nhập và xác thực để lưu địa điểm
      </button>
    );
  return <Journal key={user.id} places={places} detail={detail} />;
}
function Journal({ places, detail }: { places: Stop[]; detail: boolean }) {
  const [rows, setRows] = useState<Visit[]>([]);
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    call({})
      .then((result) => {
        if (active) setRows(result);
      })
      .catch(() => {
        if (active) setError(true);
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, []);
  async function save(data: object) {
    setBusy(true);
    setError(false);
    try {
      setRows(await call(data));
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  const visited = places.filter((p) => rows.some((r) => r.place === p.place && r.visited));
  const current = detail ? places[0] : (visited.find((p) => p.place === selected) ?? visited[0]);
  const row = rows.find((r) => r.place === current?.place);
  return (
    <section style={{ marginBlock: "2rem", display: "grid", gap: "1rem" }}>
      {error && <p role="alert">Không thể tải hoặc lưu địa điểm. Vui lòng thử lại.</p>}
      {!detail &&
        (["wish", "visited"] as const).map((field) => (
          <section key={field}>
            <h2>{field === "wish" ? "Muốn đi" : "Bản đồ đã đi"}</h2>
            {!busy && !rows.some((r) => r[field]) && <p>Chưa có địa điểm.</p>}
            {places.map((p) => {
              const item = rows.find((r) => r.place === p.place && r[field]);
              return (
                item && (
                  <p key={p.place}>
                    <a href={`/dia-diem/${p.place}`}>{p.name}</a> {item.stars && `${item.stars} ★`}{" "}
                    {field === "visited" && (
                      <button
                        type="button"
                        className="button"
                        aria-pressed={p === current}
                        onClick={() => setSelected(p.place)}
                      >
                        Xem trên bản đồ
                      </button>
                    )}
                  </p>
                )
              );
            })}
          </section>
        ))}
      {current && (
        <>
          {detail ? (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
              <button
                className="button button-dark"
                type="button"
                disabled={busy}
                onClick={() => save({ place: current.place, wish: !row?.wish })}
              >
                {row?.wish ? "Bỏ khỏi danh sách muốn đi" : "Muốn đi"}
              </button>
              {row?.visited ? (
                <label>
                  Đã check-in · Đánh giá{" "}
                  <select
                    disabled={busy}
                    value={row.stars ?? ""}
                    onChange={(e) => save({ place: current.place, stars: Number(e.target.value) })}
                  >
                    <option value="" disabled>
                      Chọn số sao
                    </option>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>
                        {n} ★
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <button
                  className="button button-dark"
                  type="button"
                  disabled={busy}
                  onClick={() => save({ place: current.place, checkIn: true })}
                >
                  Check-in
                </button>
              )}
              <a href="/da-di">Địa điểm của tôi</a>
            </div>
          ) : (
            <strong>{current.name}</strong>
          )}
          <iframe
            loading="lazy"
            referrerPolicy="no-referrer"
            title={`Bản đồ ${current.name}`}
            width="100%"
            height="320"
            src={`https://www.openstreetmap.org/export/embed.html?bbox=${current.lon - 0.009},${current.lat - 0.006},${current.lon + 0.009},${current.lat + 0.006}&layer=mapnik&marker=${current.lat},${current.lon}`}
          />
        </>
      )}
    </section>
  );
}
