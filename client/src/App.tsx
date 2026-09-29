import { useCallback, useEffect, useState } from "react";
import { api, type Seat } from "./api";

const today = () => new Date().toLocaleDateString("sv-SE"); // YYYY-MM-DD(ローカル時刻)
const CELL = 72;

export function App() {
  const [date, setDate] = useState(today);
  const [userName, setUserName] = useState(() => localStorage.getItem("userName") ?? "");
  const [seats, setSeats] = useState<Seat[]>([]);
  const [message, setMessage] = useState<{ type: "ok" | "error"; text: string } | null>(null);
  const [adminToken, setAdminToken] = useState("");
  const [showAdmin, setShowAdmin] = useState(false);

  const load = useCallback(() => {
    api.seats(date).then(setSeats).catch((e) => setMessage({ type: "error", text: e.message }));
  }, [date]);
  useEffect(load, [load]);
  useEffect(() => localStorage.setItem("userName", userName), [userName]);

  const run = async (action: () => Promise<unknown>, okText: string) => {
    try {
      await action();
      setMessage({ type: "ok", text: okText });
    } catch (e) {
      setMessage({ type: "error", text: (e as Error).message });
    }
    load();
  };

  const onSeatClick = (seat: Seat) => {
    const name = userName.trim();
    if (!name) return setMessage({ type: "error", text: "先に名前を入力してください" });
    if (!seat.reservedBy) return run(() => api.reserve(seat.id, date, name), `${seat.name} を予約しました`);
    if (seat.reservedBy === name && seat.reservationId)
      return run(() => api.cancel(seat.reservationId!, name), `${seat.name} の予約をキャンセルしました`);
    setMessage({ type: "error", text: `${seat.name} は ${seat.reservedBy} さんが予約済みです` });
  };

  const reserved = seats.filter((s) => s.reservedBy).length;
  const width = Math.max(0, ...seats.map((s) => s.x + 1)) * CELL;
  const height = Math.max(0, ...seats.map((s) => s.y + 1)) * CELL;

  return (
    <main>
      <h1>座席管理</h1>
      <div className="toolbar">
        <label>日付 <input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <label>名前 <input value={userName} placeholder="例: 山田太郎" onChange={(e) => setUserName(e.target.value)} /></label>
        <span>空席 {seats.length - reserved} / {seats.length}</span>
      </div>
      {message && <p className={`message ${message.type}`}>{message.text}</p>}

      {seats.length === 0 ? (
        <p>座席がまだありません。下の「管理者メニュー」から登録してください。</p>
      ) : (
        <div className="map" style={{ width, height }}>
          {seats.map((s) => {
            const mine = s.reservedBy === userName.trim() && !!s.reservedBy;
            const cls = s.reservedBy ? (mine ? "seat mine" : "seat taken") : "seat free";
            return (
              <button key={s.id} className={cls} style={{ left: s.x * CELL, top: s.y * CELL }}
                onClick={() => onSeatClick(s)} title={s.area}>
                <strong>{s.name}</strong>
                <small>{s.reservedBy ?? "空席"}</small>
              </button>
            );
          })}
        </div>
      )}
      <p className="legend"><span className="dot free" />空席 <span className="dot mine" />自分の予約 <span className="dot taken" />予約済み(クリックで予約/自分の予約はキャンセル)</p>

      <button className="link" onClick={() => setShowAdmin(!showAdmin)}>管理者メニュー</button>
      {showAdmin && (
        <Admin seats={seats} token={adminToken} setToken={setAdminToken}
          onAdd={(seat) => run(() => api.addSeat(seat, adminToken), `${seat.name} を登録しました`)}
          onDelete={(s) => confirm(`${s.name} を削除しますか?(予約も削除されます)`) &&
            run(() => api.deleteSeat(s.id, adminToken), `${s.name} を削除しました`)} />
      )}
    </main>
  );
}

function Admin(props: {
  seats: Seat[]; token: string; setToken: (t: string) => void;
  onAdd: (s: { name: string; area: string; x: number; y: number }) => void;
  onDelete: (s: Seat) => void;
}) {
  const [name, setName] = useState("");
  const [area, setArea] = useState("");
  const [x, setX] = useState(0);
  const [y, setY] = useState(0);
  return (
    <section className="admin">
      <label>管理者トークン <input type="password" value={props.token} onChange={(e) => props.setToken(e.target.value)} /></label>
      <form onSubmit={(e) => { e.preventDefault(); props.onAdd({ name, area, x, y }); setName(""); }}>
        <input required placeholder="座席名 (例: A-1)" value={name} onChange={(e) => setName(e.target.value)} />
        <input placeholder="エリア" value={area} onChange={(e) => setArea(e.target.value)} />
        列 <input type="number" min={0} value={x} onChange={(e) => setX(Number(e.target.value))} />
        行 <input type="number" min={0} value={y} onChange={(e) => setY(Number(e.target.value))} />
        <button>座席を追加</button>
      </form>
      <ul>
        {props.seats.map((s) => (
          <li key={s.id}>{s.name}({s.area || "-"} / {s.x},{s.y}) <button onClick={() => props.onDelete(s)}>削除</button></li>
        ))}
      </ul>
    </section>
  );
}
