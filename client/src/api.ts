export type Seat = {
  id: number;
  name: string;
  area: string;
  x: number;
  y: number;
  reservationId: number | null;
  reservedBy: string | null;
};

async function request<T>(path: string, init: RequestInit = {}, adminToken?: string): Promise<T> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (adminToken) headers["x-admin-token"] = adminToken;
  const res = await fetch(path, { ...init, headers });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `エラー (${res.status})`);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

export const api = {
  seats: (date: string) => request<Seat[]>(`/api/seats?date=${date}`),
  reserve: (seatId: number, date: string, userName: string) =>
    request("/api/reservations", { method: "POST", body: JSON.stringify({ seatId, date, userName }) }),
  cancel: (id: number, userName: string) =>
    request(`/api/reservations/${id}?userName=${encodeURIComponent(userName)}`, { method: "DELETE" }),
  addSeat: (seat: { name: string; area: string; x: number; y: number }, token: string) =>
    request("/api/seats", { method: "POST", body: JSON.stringify(seat) }, token),
  deleteSeat: (id: number, token: string) =>
    request(`/api/seats/${id}`, { method: "DELETE" }, token),
};
