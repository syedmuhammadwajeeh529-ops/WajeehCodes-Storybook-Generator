import mysql from "mysql2/promise";

// Use IPv4 by default so localhost does not try ::1 first on Windows.
// Override MYSQL_HOST in .env when MySQL runs on another machine.
export const db = mysql.createPool({
  host: process.env.MYSQL_HOST || "127.0.0.1",
  port: Number(process.env.MYSQL_PORT) || 3306,
  user: process.env.MYSQL_USER || "root",
  database: process.env.MYSQL_DATABASE || "storybook_generator",
  password: process.env.MYSQL_PASSWORD,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});
