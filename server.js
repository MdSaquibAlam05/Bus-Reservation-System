// server.js
const express = require('express');
const path = require('path');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');
const bodyParser = require('body-parser');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(morgan('dev'));
app.use(express.static(path.join(__dirname, 'public')));
app.use(cookieParser());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// seed database
(async () => {
  try {
    await db.init();
    console.log('DB initialized');
  } catch (e) {
    console.error('DB init failed', e);
  }
})();

// ---------- Views ----------
app.get('/', async (req, res) => {
  // show index page; trips loaded via AJAX
  res.render('index');
});

// ---------- API ----------
// list trips (search by source/destination/date)
app.get('/api/trips', async (req, res) => {
  const { source = '', destination = '', date = '' } = req.query;
  try {
    const rows = await db.all(
      `SELECT trips.*, buses.name AS bus_name, buses.seats_total
       FROM trips JOIN buses ON trips.bus_id = buses.id
       WHERE trips.source LIKE ? AND trips.destination LIKE ? AND trips.travel_date LIKE ?
       ORDER BY departure_time`,
      [`%${source}%`, `%${destination}%`, date ? `%${date}%` : '%']
    );
    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: 'DB error' });
  }
});

// seats for a trip
app.get('/api/trips/:id/seats', async (req, res) => {
  try {
    const trip = await db.get('SELECT trips.*, buses.seats_total FROM trips JOIN buses ON trips.bus_id=buses.id WHERE trips.id = ?', [req.params.id]);
    if (!trip) return res.status(404).json({ error: 'Trip not found' });
    const booked = await db.all('SELECT seat_no FROM bookings WHERE trip_id = ? AND status = ?', [req.params.id, 'CONFIRMED']);
    res.json({ total: trip.seats_total, booked: booked.map(b => b.seat_no) });
  } catch (e) {
    res.status(500).json({ error: 'DB error' });
  }
});

// book a seat (no auth for simplicity)
app.post('/api/bookings', async (req, res) => {
  const { trip_id, seat_no, passenger_name, phone } = req.body;
  if (!trip_id || !seat_no || !passenger_name) return res.status(400).json({ error: 'Missing fields' });
  try {
    const trip = await db.get('SELECT trips.*, buses.seats_total FROM trips JOIN buses ON trips.bus_id=buses.id WHERE trips.id = ?', [trip_id]);
    if (!trip) return res.status(404).json({ error: 'Trip not found' });
    if (seat_no < 1 || seat_no > trip.seats_total) return res.status(400).json({ error: 'Seat out of range' });

    const ins = await db.run('INSERT INTO bookings(trip_id, seat_no, passenger_name, phone, status, pnr) VALUES(?,?,?,?,?,?)', [trip_id, seat_no, passenger_name, phone || '', 'CONFIRMED', null]);
    const pnr = 'PNR' + String(ins.lastID).padStart(8, '0');
    await db.run('UPDATE bookings SET pnr = ? WHERE id = ?', [pnr, ins.lastID]);
    const booking = await db.get('SELECT * FROM bookings WHERE id = ?', [ins.lastID]);
    res.json(booking);
  } catch (e) {
    if (String(e).includes('UNIQUE')) return res.status(409).json({ error: 'Seat already booked' });
    console.error(e);
    res.status(500).json({ error: 'Booking failed' });
  }
});

// my bookings (by phone query param)
app.get('/api/bookings', async (req, res) => {
  const { phone } = req.query;
  if (!phone) return res.json([]);
  const rows = await db.all(`SELECT b.*, t.source, t.destination, t.travel_date, t.departure_time, t.price
    FROM bookings b JOIN trips t ON b.trip_id = t.id WHERE b.phone = ? ORDER BY b.created_at DESC`, [phone]);
  res.json(rows);
});

// cancel booking
app.post('/api/bookings/:id/cancel', async (req, res) => {
  const id = req.params.id;
  const booking = await db.get('SELECT * FROM bookings WHERE id = ?', [id]);
  if (!booking) return res.status(404).json({ error: 'Not found' });
  if (booking.status !== 'CONFIRMED') return res.status(400).json({ error: 'Already cancelled' });
  await db.run("UPDATE bookings SET status='CANCELLED' WHERE id = ?", [id]);
  res.json({ ok: true });
});

// ticket (render printable page)
app.get('/ticket/:id', async (req, res) => {
  const id = req.params.id;
  const b = await db.get(`SELECT b.*, t.source, t.destination, t.travel_date, t.departure_time, t.price, bs.name as bus_name, bs.number as bus_number
    FROM bookings b JOIN trips t ON b.trip_id = t.id JOIN buses bs ON t.bus_id = bs.id WHERE b.id = ?`, [id]);
  if (!b) return res.status(404).send('Ticket not found');
  res.render('ticket', { booking: b });
});

// serve favicon or other assets can be handled by static middleware

app.listen(PORT, () => console.log(`🚍 Server running at http://localhost:${PORT}`));
