import { pool } from "../db/pool";
import { RowDataPacket } from "../db/types";
import { syncDlsLoanHistory } from "./dls";

const DAY_MS = 24 * 60 * 60 * 1000;
const RETRY_MS = 60 * 60 * 1000;
let timer: NodeJS.Timeout | undefined;
let running = false;
let resumeFrom = "";

const delayUntilNextDay = () => {
  const now = new Date();
  const next = new Date(now);
  next.setHours(0, 0, 0, 0);
  next.setDate(next.getDate() + 1);
  return next.getTime() - now.getTime();
};

const schedule = (delay: number) => {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void run(), delay);
};

const run = async () => {
  if (running) return;
  running = true;
  let failedKey = "";
  try {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT id, dls_user_key AS userKey FROM users
       WHERE dls_user_key IS NOT NULL AND dls_user_key <> ''
       ORDER BY id ASC`
    );
    const users = rows.filter((row) => !resumeFrom || String(row.userKey) >= resumeFrom);
    for (const user of users) {
      failedKey = String(user.userKey);
      await syncDlsLoanHistory(failedKey);
      failedKey = "";
    }
    resumeFrom = "";
    schedule(delayUntilNextDay());
  } catch (error) {
    console.error("DLS loan history sync failed; retrying from failed student in one hour.", error);
    if (failedKey) resumeFrom = failedKey;
    schedule(RETRY_MS);
  } finally {
    running = false;
  }
};

export const startLoanHistoryScheduler = () => schedule(0);
export const stopLoanHistoryScheduler = () => { if (timer) clearTimeout(timer); };
