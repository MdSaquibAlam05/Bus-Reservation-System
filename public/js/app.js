// public/js/app.js
(async function(){
  const $ = (id)=>document.getElementById(id);
  const toast = (txt)=>{
    const t = $('toast'); t.textContent=txt; t.classList.remove('hidden');
    setTimeout(()=>t.classList.add('hidden'),1800);
  };

  // search trips
  async function fetchTrips(q = {}) {
    const params = new URLSearchParams(q);
    const res = await fetch('/api/trips?' + params.toString());
    const trips = await res.json();
    renderTrips(trips);
  }

  function renderTrips(trips){
    const wrap = document.getElementById('trips');
    wrap.innerHTML = '';
    if(!trips.length) { wrap.innerHTML = '<div class="trip-card"><em>No trips found</em></div>'; return; }
    trips.forEach(t => {
      const el = document.createElement('div'); el.className='trip-card';
      el.innerHTML = `
        <div>
          <div style="font-weight:700">${t.source} → ${t.destination}</div>
          <div class="meta">${t.travel_date} · ${t.departure_time} · ${t.bus_name}</div>
        </div>
        <div class="price">₹${t.price}</div>
        <div style="margin-top:10px">
          <button class="btn" data-id="${t.id}">View Seats</button>
        </div>
      `;
      wrap.appendChild(el);
      el.querySelector('button').addEventListener('click', ()=>openSeats(t));
    });
  }

  // search form
  $('searchBtn').addEventListener('click', ()=>{
    fetchTrips({ source: $('src').value.trim(), destination: $('dst').value.trim(), date: $('date').value });
  });

  // bookings panel
  $('btnSearchBookings').addEventListener('click', async ()=>{
    const phone = $('phoneSearch').value.trim();
    if(!phone) return toast('Enter phone to view bookings');
    const res = await fetch('/api/bookings?phone=' + encodeURIComponent(phone));
    const list = await res.json();
    const panel = $('bookPanel');
    const container = $('myBookings');
    container.innerHTML = '';
    if(!list.length) container.innerHTML = '<div>No bookings</div>';
    else{
      list.forEach(b=>{
        const d = document.createElement('div'); d.className='p-2'; d.style.borderBottom='1px solid rgba(255,255,255,0.03)';
        d.innerHTML = `<div style="font-weight:700">${b.source} → ${b.destination} · Seat ${b.seat_no}</div>
          <div style="font-size:13px;">PNR: ${b.pnr} · ${b.travel_date} · ${b.departure_time}</div>
          <div style="margin-top:6px"><button data-id="${b.id}" class="btn small">Print</button> <button data-id="${b.id}" class="btn small">Cancel</button></div>`;
        container.appendChild(d);
        const [printBtn, cancelBtn] = d.querySelectorAll('button');
        printBtn.addEventListener('click', ()=> window.open('/ticket/' + b.id, '_blank'));
        cancelBtn.addEventListener('click', async ()=>{
          const r = await fetch('/api/bookings/' + b.id + '/cancel', { method:'POST' });
          const j = await r.json();
          if(j.ok){ toast('Cancelled'); printBtn.disabled = true; cancelBtn.disabled = true; fetchTrips(); }
          else toast(j.error || 'Failed');
        });
      });
    }
    panel.classList.remove('hidden');
  });
  $('closePanel').addEventListener('click', ()=>$('bookPanel').classList.add('hidden'));

  // seat modal logic
  let currentTrip = null;
  function openSeats(trip){
    currentTrip = trip;
    $('seatMeta').textContent = `${trip.source} → ${trip.destination} · ${trip.travel_date} · ${trip.departure_time}`;
    $('seatSelected').value = '';
    $('passenger').value = '';
    $('phone').value = '';
    fetch('/api/trips/' + trip.id + '/seats').then(r=>r.json()).then(renderSeatGrid);
    $('seatModal').classList.remove('hidden');
  }
  $('closeSeat').addEventListener('click', ()=>$('seatModal').classList.add('hidden'));

  function renderSeatGrid(info){
    const grid = $('seatGrid'); grid.innerHTML = '';
    for(let i=1;i<=info.total;i++){
      const btn = document.createElement('button'); btn.className='seat';
      btn.textContent = i;
      if(info.booked.includes(i)){ btn.classList.add('booked'); btn.disabled = true; }
      btn.addEventListener('click', ()=>{ $('seatSelected').value = i; });
      grid.appendChild(btn);
    }
  }

  $('confirmBook').addEventListener('click', async ()=>{
    const seat = parseInt($('seatSelected').value);
    const name = $('passenger').value.trim();
    const phone = $('phone').value.trim();
    if(!seat || !name) return toast('Select seat and enter name');
    try{
      const res = await fetch('/api/bookings', {
        method:'POST',
        headers: { 'Content-Type':'application/json' },
        body: JSON.stringify({ trip_id: currentTrip.id, seat_no: seat, passenger_name: name, phone })
      });
      const j = await res.json();
      if(j.error) return toast(j.error);
      toast('Booked! PNR: ' + j.pnr);
      $('seatModal').classList.add('hidden');
      fetchTrips();
    }catch(e){ toast('Booking failed') }
  });

  // init: load trips for today's seeded date
  fetchTrips();
})();
