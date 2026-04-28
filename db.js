// db.js
const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const DB_PATH = path.join(__dirname, 'data.sqlite');

const db = new sqlite3.Database(DB_PATH);

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err); else resolve(this);
    });
  });
}
function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => err ? reject(err) : resolve(row));
  });
}
function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => err ? reject(err) : resolve(rows));
  });
}

async function init() {
  await run(`CREATE TABLE IF NOT EXISTS buses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT,
    number TEXT,
    seats_total INTEGER
  )`);
  await run(`CREATE TABLE IF NOT EXISTS trips (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    bus_id INTEGER,
    source TEXT,
    destination TEXT,
    travel_date TEXT,
    departure_time TEXT,
    price INTEGER
  )`);
  await run(`CREATE TABLE IF NOT EXISTS bookings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    trip_id INTEGER,
    seat_no INTEGER,
    passenger_name TEXT,
    phone TEXT,
    status TEXT DEFAULT 'CONFIRMED',
    pnr TEXT UNIQUE,
    created_at TEXT DEFAULT (datetime('now'))
  )`);

  // seed if empty
  const c = await get('SELECT COUNT(*) as c FROM buses');
  if (!c || c.c === 0) {
    const b = await run('INSERT INTO buses(name, number, seats_total) VALUES(?,?,?)', ['Silver Express', 'BR12AB1234', 36]);
    const busId = b.lastID;
    const today = new Date();
    const d = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
    await run('INSERT INTO trips(bus_id, source, destination, travel_date, departure_time, price) VALUES(?,?,?,?,?,?)', [busId, 'Patna', 'Delhi', d, '18:30', 899]);
    await run('INSERT INTO trips(bus_id, source, destination, travel_date, departure_time, price) VALUES(?,?,?,?,?,?)', [busId, 'Patna', 'Kolkata', d, '19:00', 749]);

  }
}

module.exports = { run, get, all, init };
