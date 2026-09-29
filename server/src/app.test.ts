import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import type { Server } from "node:http";
import { createApp } from "./app.js";
import { openDb } from "./db.js";

let server: Server;
let base: string;
const admin = { "content-type": "application/json", "x-admin-token": "t" };
const json = { "content-type": "application/json" };

before(async () => {
  server = createApp(openDb(":memory:"), "t").listen(0);
  base = `http://localhost:${(server.address() as AddressInfo).port}`;
});
after(() => server.close());

describe("seats & reservations", () => {
  it("座席登録は管理者のみ", async () => {
    const body = JSON.stringify({ name: "A-1", area: "A", x: 0, y: 0 });
    assert.equal((await fetch(`${base}/api/seats`, { method: "POST", headers: json, body })).status, 401);
    assert.equal((await fetch(`${base}/api/seats`, { method: "POST", headers: admin, body })).status, 201);
    assert.equal((await fetch(`${base}/api/seats`, { method: "POST", headers: admin, body })).status, 409);
    await fetch(`${base}/api/seats`, {
      method: "POST", headers: admin, body: JSON.stringify({ name: "A-2", area: "A", x: 1, y: 0 }),
    });
  });

  it("同じ席・同じ人の二重予約を防ぐ", async () => {
    const reserve = (seatId: number, userName: string, date = "2026-10-01") =>
      fetch(`${base}/api/reservations`, {
        method: "POST", headers: json, body: JSON.stringify({ seatId, date, userName }),
      });
    assert.equal((await reserve(1, "alice")).status, 201);
    assert.equal((await reserve(1, "bob")).status, 409); // 同じ席
    assert.equal((await reserve(2, "alice")).status, 409); // 同じ人が同日に別席
    assert.equal((await reserve(2, "alice", "2026-10-02")).status, 201); // 別日はOK
  });

  it("空席状況とキャンセル", async () => {
    const seats = (await (await fetch(`${base}/api/seats?date=2026-10-01`)).json()) as any[];
    const a1 = seats.find((s) => s.name === "A-1");
    assert.equal(a1.reservedBy, "alice");
    assert.equal(seats.find((s) => s.name === "A-2").reservedBy, null);

    const url = `${base}/api/reservations/${a1.reservationId}`;
    assert.equal((await fetch(`${url}?userName=bob`, { method: "DELETE" })).status, 403);
    assert.equal((await fetch(`${url}?userName=alice`, { method: "DELETE" })).status, 204);
  });
});
