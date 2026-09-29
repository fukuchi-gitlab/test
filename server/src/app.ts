import express, { type NextFunction, type Request, type Response } from "express";
import type { DatabaseSync } from "node:sqlite";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const isConstraintError = (e: unknown) =>
  e instanceof Error && /constraint/i.test(e.message);

export function createApp(db: DatabaseSync, adminToken = process.env.ADMIN_TOKEN ?? "admin") {
  const app = express();
  app.use(express.json());

  const requireAdmin = (req: Request, res: Response, next: NextFunction) => {
    if (req.header("x-admin-token") !== adminToken) {
      res.status(401).json({ error: "管理者トークンが正しくありません" });
      return;
    }
    next();
  };

  const parseSeat = (body: any) => {
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    const area = typeof body?.area === "string" ? body.area.trim() : "";
    const x = Number(body?.x ?? 0);
    const y = Number(body?.y ?? 0);
    if (!name || !Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0) return null;
    return { name, area, x, y };
  };

  // 座席一覧。date 指定時は当日の予約状況を付与する
  app.get("/api/seats", (req, res) => {
    const date = String(req.query.date ?? "");
    if (date && !DATE_RE.test(date)) {
      res.status(400).json({ error: "date は YYYY-MM-DD 形式で指定してください" });
      return;
    }
    const rows = db
      .prepare(
        `SELECT s.id, s.name, s.area, s.x, s.y,
                r.id AS reservationId, r.user_name AS reservedBy
         FROM seats s
         LEFT JOIN reservations r ON r.seat_id = s.id AND r.date = ?
         ORDER BY s.area, s.name`,
      )
      .all(date);
    res.json(rows);
  });

  app.post("/api/seats", requireAdmin, (req, res) => {
    const seat = parseSeat(req.body);
    if (!seat) {
      res.status(400).json({ error: "座席名は必須で、x/y は 0 以上の整数にしてください" });
      return;
    }
    try {
      const r = db
        .prepare("INSERT INTO seats (name, area, x, y) VALUES (?, ?, ?, ?)")
        .run(seat.name, seat.area, seat.x, seat.y);
      res.status(201).json({ id: Number(r.lastInsertRowid), ...seat });
    } catch (e) {
      if (isConstraintError(e)) {
        res.status(409).json({ error: "同じ名前の座席が既にあります" });
        return;
      }
      throw e;
    }
  });

  app.put("/api/seats/:id", requireAdmin, (req, res) => {
    const seat = parseSeat(req.body);
    if (!seat) {
      res.status(400).json({ error: "座席名は必須で、x/y は 0 以上の整数にしてください" });
      return;
    }
    try {
      const r = db
        .prepare("UPDATE seats SET name = ?, area = ?, x = ?, y = ? WHERE id = ?")
        .run(seat.name, seat.area, seat.x, seat.y, Number(req.params.id));
      if (r.changes === 0) {
        res.status(404).json({ error: "座席が見つかりません" });
        return;
      }
      res.json({ id: Number(req.params.id), ...seat });
    } catch (e) {
      if (isConstraintError(e)) {
        res.status(409).json({ error: "同じ名前の座席が既にあります" });
        return;
      }
      throw e;
    }
  });

  app.delete("/api/seats/:id", requireAdmin, (req, res) => {
    const r = db.prepare("DELETE FROM seats WHERE id = ?").run(Number(req.params.id));
    if (r.changes === 0) {
      res.status(404).json({ error: "座席が見つかりません" });
      return;
    }
    res.status(204).end();
  });

  app.get("/api/reservations", (req, res) => {
    const date = String(req.query.date ?? "");
    if (!DATE_RE.test(date)) {
      res.status(400).json({ error: "date は YYYY-MM-DD 形式で指定してください" });
      return;
    }
    const rows = db
      .prepare(
        `SELECT r.id, r.seat_id AS seatId, s.name AS seatName, r.date, r.user_name AS userName
         FROM reservations r JOIN seats s ON s.id = r.seat_id
         WHERE r.date = ? ORDER BY s.name`,
      )
      .all(date);
    res.json(rows);
  });

  app.post("/api/reservations", (req, res) => {
    const seatId = Number(req.body?.seatId);
    const date = String(req.body?.date ?? "");
    const userName = typeof req.body?.userName === "string" ? req.body.userName.trim() : "";
    if (!Number.isInteger(seatId) || !DATE_RE.test(date) || !userName) {
      res.status(400).json({ error: "seatId・date・userName は必須です" });
      return;
    }
    if (!db.prepare("SELECT 1 FROM seats WHERE id = ?").get(seatId)) {
      res.status(404).json({ error: "座席が見つかりません" });
      return;
    }
    try {
      const r = db
        .prepare("INSERT INTO reservations (seat_id, date, user_name) VALUES (?, ?, ?)")
        .run(seatId, date, userName);
      res.status(201).json({ id: Number(r.lastInsertRowid), seatId, date, userName });
    } catch (e) {
      if (isConstraintError(e)) {
        const taken = db
          .prepare("SELECT 1 FROM reservations WHERE seat_id = ? AND date = ?")
          .get(seatId, date);
        res.status(409).json({
          error: taken ? "この座席は既に予約されています" : "この日は既に別の座席を予約しています",
        });
        return;
      }
      throw e;
    }
  });

  // キャンセルは予約者本人の名前を確認する(認証なしMVPの簡易チェック)
  app.delete("/api/reservations/:id", (req, res) => {
    const id = Number(req.params.id);
    const row = db.prepare("SELECT user_name FROM reservations WHERE id = ?").get(id) as
      | { user_name: string }
      | undefined;
    if (!row) {
      res.status(404).json({ error: "予約が見つかりません" });
      return;
    }
    const isAdmin = req.header("x-admin-token") === adminToken;
    const userName = String(req.query.userName ?? "");
    if (!isAdmin && userName !== row.user_name) {
      res.status(403).json({ error: "他の人の予約はキャンセルできません" });
      return;
    }
    db.prepare("DELETE FROM reservations WHERE id = ?").run(id);
    res.status(204).end();
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error(err);
    res.status(500).json({ error: "サーバーエラーが発生しました" });
  });

  return app;
}
