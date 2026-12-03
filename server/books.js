import { db } from "./db.js";
const BOOK_COLUMNS = ["title","idea","perspective","audience","format","language","genre","characters","setting","chapters","summary","directions","story_length","cover_url","chapter_count"];
const JSON_COLUMNS = new Set(["characters","chapters","directions"]);
let schemaReady;
async function ensureBookSchema() {
  if (!schemaReady) schemaReady = (async () => {
    const [rows] = await db.query("SHOW COLUMNS FROM books");
    const existing = new Set(rows.map(row => row.Field));
    const cover = rows.find(row => row.Field === "cover_url");
    if (cover && String(cover.Type).toLowerCase() !== "longtext") await db.query("ALTER TABLE books MODIFY COLUMN cover_url LONGTEXT");
    const missing = {characters:"LONGTEXT",setting:"TEXT",chapters:"LONGTEXT",directions:"LONGTEXT",nexus_user_id:"BIGINT UNSIGNED NULL"};
    for (const [column,definition] of Object.entries(missing)) if (!existing.has(column)) await db.query(`ALTER TABLE books ADD COLUMN \`${column}\` ${definition}`);
    const [indexes] = await db.query("SHOW INDEX FROM books");
    if (!indexes.some(index => index.Key_name === "idx_books_nexus_user")) await db.query("CREATE INDEX idx_books_nexus_user ON books (nexus_user_id, updated_at)");
  })().catch(error => { schemaReady = undefined; throw error; });
  return schemaReady;
}
function parseJson(value) { if (value == null || value === "") return []; if (typeof value !== "string") return value; try { return JSON.parse(value); } catch { return []; } }
function serialize(column,value) { return JSON_COLUMNS.has(column) ? JSON.stringify(value ?? []) : value ?? null; }
function toBook(row) {
  if (!row) return null;
  const {nexus_user_id:_owner,...book}=row;
  return {...book,characters:parseJson(book.characters),chapters:parseJson(book.chapters),directions:parseJson(book.directions),created_date:book.created_at,updated_date:book.updated_at};
}
function writable(book) { return BOOK_COLUMNS.filter(column => Object.hasOwn(book,column)).map(column => [column,serialize(column,book[column])]); }
function hasSavedChapters(row) { const chapters=parseJson(row.chapters); return Array.isArray(chapters) && chapters.some(chapter => chapter?.saved===true); }
export async function createBook(book,ownerId) {
  await ensureBookSchema();
  const entries=writable({...book,chapters:book.chapters??[]});
  const columns=["nexus_user_id",...entries.map(([column])=>column)];
  const values=[ownerId,...entries.map(([,value])=>value)];
  const [result]=await db.execute(`INSERT INTO books (${columns.map(column=>`\`${column}\``).join(", ")}) VALUES (${columns.map(()=>"?").join(", ")})`,values);
  return getBook(result.insertId,ownerId);
}
export async function getBook(id,ownerId) {
  await ensureBookSchema();
  const [rows]=await db.execute("SELECT * FROM books WHERE id = ? AND nexus_user_id = ? LIMIT 1",[id,ownerId]);
  return toBook(rows[0]);
}
export async function listBooks(limit=50,ownerId) {
  await ensureBookSchema();
  const safeLimit=Math.min(Math.max(Number(limit)||50,1),100);
  const [rows]=await db.execute("SELECT * FROM books WHERE nexus_user_id = ? ORDER BY updated_at DESC",[ownerId]);
  return rows.filter(hasSavedChapters).slice(0,safeLimit).map(toBook);
}
export async function updateBook(id,updates,ownerId) {
  await ensureBookSchema();
  const entries=writable(updates);
  if (!entries.length) return getBook(id,ownerId);
  const [result]=await db.execute(`UPDATE books SET ${entries.map(([column])=>`\`${column}\` = ?`).join(", ")} WHERE id = ? AND nexus_user_id = ?`,[...entries.map(([,value])=>value),id,ownerId]);
  return result.affectedRows ? getBook(id,ownerId) : null;
}
export async function deleteBook(id,ownerId) {
  await ensureBookSchema();
  const [result]=await db.execute("DELETE FROM books WHERE id = ? AND nexus_user_id = ?",[id,ownerId]);
  return result.affectedRows>0;
}
