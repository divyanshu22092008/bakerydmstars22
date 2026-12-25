/* designs, bakeries, customiser, orders, tracking */
const STATUS = {
  quote_requested: ['📨', 'Quote maanga gaya'], quoted: ['💬', 'Price quote aaya'], placed: ['🧾', 'Order placed'],
  accepted: ['✅', 'Accept ho gaya'], baking: ['🔥', 'Baking'], decorating: ['🎨', 'Decorating'],
  packed: ['📦', 'DM Stars box me pack'], out_for_delivery: ['🛵', 'Raaste me'], delivered: ['🎉', 'Delivered'],
  rejected: ['❌', 'Reject hua'], cancelled: ['🚫', 'Cancel hua'],
};
const badge = (s) => `<span class="badge ${s}">${STATUS[s][0]} ${STATUS[s][1]}</span>`;
const art = (d) => (d.image ? `<img class="cake" src="${esc(d.image)}" alt="${esc(d.name)}">` : cakeSVG({ color: d.color, toppings: ['Cherries'] }));

async function designsPage(theme) {
  const list = await api('/designs' + (theme ? `?theme=${encodeURIComponent(theme)}` : ''));
  app.innerHTML = `<h2>Cake designs</h2>
    <div class="chips"><a class="chip ${theme ? '' : 'on'}" href="#/designs">All</a>${OPTIONS.themes.map((t) => `<a class="chip ${t === theme ? 'on' : ''}" href="#/designs/${t}">${t}</a>`).join('')}</div>
    <div class="cards">${list.map((d) => `<article class="card tilt">${art(d)}<h3>${esc(d.name)}</h3>
      <p>${esc(d.flavour)} · ${esc(d.theme)}<br><small>🏪 ${esc(d.bakery.bakery.shopName)}, ${esc(d.bakery.bakery.city)}</small></p>
      <p><b>₹${d.pricePerKg}/kg</b></p><a class="btn" href="#/customise/design/${d._id}">Order karein</a></article>`).join('')
    || '<p>Abhi koi design nahi. <a href="#/customise">Apna banayein →</a></p>'}</div>`;
}

async function bakeriesPage() {
  const list = await api('/bakeries');
  app.innerHTML = `<h2>Partner bakeries</h2><div id="map" class="map tall"></div><div class="cards">${list.map(({ _id, bakery: k }) => `
    <article class="card"><h3>🏪 ${esc(k.shopName)}</h3><p>${esc(k.description)}</p>
    <small>📍 ${esc(k.address)}, ${esc(k.city)} ${esc(k.pincode)}<br>🕘 ${esc(k.openTime)} to ${esc(k.closeTime)} · 🛵 ${k.radiusKm} km<br>FSSAI: ${esc(k.fssai)}${k.specialities ? `<br>⭐ ${esc(k.specialities)}` : ''}</small>
    <a class="btn" href="#/customise/bakery/${_id}">Custom cake order</a></article>`).join('') || '<p>Abhi koi bakery register nahi hai.</p>'}</div>`;
  const map = makeMap($('#map'));
  list.forEach(({ bakery: k }) => pin(k.location, '🏪', map).bindPopup(esc(k.shopName)));
  if (list.length) map.fitBounds(list.map(({ bakery: k }) => [k.location.lat, k.location.lng]), { maxZoom: 13, padding: [30, 30] });
}

async function customisePage(kind, value) {
  const [bakeries, designs] = await Promise.all([api('/bakeries'), api('/designs')]);
  const design = kind === 'design' ? designs.find((d) => d._id === value) : null;
  const chosen = design?.bakery._id || (kind === 'bakery' ? value : '');
  let location_, photo = '';
  const now = new Date(Date.now() + 24 * 36e5 - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
  app.innerHTML = `<h2>${design ? esc(design.name) : 'Apna cake design karein'}</h2>
  <form class="builder">
    <div class="preview card"><div id="view"></div><p id="price"></p></div>
    <div class="card">
      <h3>1️⃣ Cake</h3>
      <label>Bakery<select name="bakery" required ${design ? 'disabled' : ''}>${bakeries.map((b) => `<option value="${b._id}" ${b._id === chosen ? 'selected' : ''}>${esc(b.bakery.shopName)}, ${esc(b.bakery.city)}</option>`).join('')}</select></label>
      <div class="grid2">
        <label>Flavour<select name="flavour">${opts(OPTIONS.flavours, design?.flavour || (kind === 'flavour' ? value : ''))}</select></label>
        <label>Shape<select name="shape">${opts(OPTIONS.shapes)}</select></label>
        <label>Weight (kg)<select name="weight">${opts(OPTIONS.weights, 1)}</select></label>
        <label>Tiers<select name="tiers">${opts([1, 2, 3])}</select></label>
        <label>Cake colour<input type="color" name="color" value="${esc(design?.color || '#f7a8c4')}"></label>
        <label>Cream colour<input type="color" name="accent" value="#ffffff"></label>
      </div>
      <p>Toppings</p><div class="chips">${OPTIONS.toppings.map((t) => `<label class="chip"><input type="checkbox" name="toppings" value="${t}"> ${t}</label>`).join('')}</div>
      ${field('Cake par message', 'message', 'maxlength="40" placeholder="Happy Birthday Riya"')}
      <label class="check"><input type="checkbox" name="eggless"> Eggless</label>
      <label>Special instructions / apna idea<textarea name="notes" maxlength="600" placeholder="Theme, design, allergy, kuch bhi..."></textarea></label>
      <label>Apne design ki photo (optional)<input type="file" id="photo" accept="image/jpeg,image/png,image/webp"></label>
      <h3>2️⃣ Delivery</h3>
      ${field('Kab chahiye', 'deliverAt', `type="datetime-local" value="${now}" required`)}
      ${field('Mobile', 'phone', `required pattern="[6-9][0-9]{9}" value="${esc(me?.phone || '')}"`)}
      <label>Address<textarea name="address" required maxlength="250"></textarea></label>
      <p class="hint">👇 Map par delivery location tap karein <button type="button" class="btn alt sm" id="loc">📍 Meri location</button></p>
      <div id="map" class="map"></div>
      <h3>3️⃣ Payment</h3>
      <button type="button" class="btn" disabled>💳 Online payment (Coming soon)</button>
      <button class="btn" type="submit">${design ? 'Order place karein' : 'Bakery se price quote maangein'}</button>
    </div>
  </form>`;
  const form = $('form');
  const spec = () => {
    const f = new FormData(form);
    return { ...Object.fromEntries(f), toppings: f.getAll('toppings'), tiers: +f.get('tiers'), weight: +f.get('weight'), eggless: f.has('eggless') };
  };
  const draw = () => {
    const c = spec();
    $('#view').innerHTML = cakeSVG(c);
    $('#price').innerHTML = design ? `<b>Total: ₹${Math.round(design.pricePerKg * c.weight)}</b>` : '<small>Custom cake: price bakery batayegi, aap accept karoge tabhi order banega.</small>';
  };
  form.oninput = draw; draw();
  const picker = locationPicker($('#map'), (l) => (location_ = l));
  $('#loc').onclick = picker.locate;
  const shop = () => bakeries.find((b) => b._id === form.bakery.value);
  const showShop = () => { const s = shop(); if (s) { pin(s.bakery.location, '🏪', picker.map); picker.map.setView([s.bakery.location.lat, s.bakery.location.lng], 13); } };
  showShop();
  $('#photo').onchange = async (e) => { photo = await shrink(e.target.files[0]).catch(() => { toast('Photo padh nahi paaye'); return ''; }); };
  onSubmit(form, async () => {
    if (!me) { toast('Order ke liye customer login karein'); return window.open('#/login', '_blank'); } // design kho na jaye
    if (me.role !== 'customer') throw new Error('Customer account se order karein');
    if (!location_) throw new Error('Map par delivery location lagayein');
    const c = spec();
    const o = await api('/orders', {
      bakery: design ? chosen : form.bakery.value, design: design?._id, location: location_,
      address: c.address, phone: c.phone, deliverAt: new Date(c.deliverAt).toISOString(), cake: { ...c, photo },
    });
    go('#/order/' + o._id);
  });
  // dusri tab me login hua ho to
  const refresh = async () => (me = await api('/me').catch(() => me));
  window.addEventListener('focus', refresh);
  cleanup.push(() => window.removeEventListener('focus', refresh));
}

async function ordersPage() {
  const here = location.hash;
  const draw = async () => {
    const list = await api('/orders');
    if (location.hash !== here) return; // user page chhod chuka
    app.innerHTML = `<h2>${me.role === 'bakery' ? `📋 ${esc(me.bakery.shopName)}: orders` : 'Mere orders'}</h2>
      ${me.role === 'bakery' && !me.approved ? '<p class="hint">⏳ Approval pending: abhi customers ko aapki bakery nahi dikhegi.</p>' : ''}
      <div class="cards">${list.map((o) => `<a class="card link" href="#/order/${o._id}">${badge(o.status)}<h3>${esc(o.title)}</h3>
        <p>${esc(o.cake.flavour)}, ${o.cake.weight} kg<br>${esc(me.role === 'bakery' ? o.customer.name : o.bakery.bakery.shopName)}</p>
        <small>Delivery: ${new Date(o.deliverAt).toLocaleString('en-IN')}</small><b>${o.price ? '₹' + o.price : 'Quote pending'}</b></a>`).join('') || '<p>Abhi koi order nahi.</p>'}</div>`;
  };
  await draw();
  if (location.hash !== here) return;
  const timer = setInterval(() => draw().catch(() => {}), 15000); // naye orders apne aap
  cleanup.push(() => clearInterval(timer));
}

async function trackPage(orderId) {
  let map, rider, watch, sim;
  const stop = () => { if (watch !== undefined) navigator.geolocation.clearWatch(watch); clearInterval(sim); watch = sim = undefined; };
  const send = (p) => api(`/orders/${orderId}/location`, p).catch((e) => { toast(e.message); stop(); });
  app.innerHTML = '<div class="track"><div class="card" id="info"></div><div class="card"><div id="map" class="map tall"></div><p id="eta"></p><div id="actions" class="row"></div></div></div>';

  const root = $('.track');
  const draw = async () => {
    const o = await api('/orders/' + orderId);
    if (!root.isConnected) return;
    const isBakery = me.role === 'bakery', c = o.cake, shop = o.bakery.bakery.location;
    const flow = [...(o.custom ? ['quote_requested', 'quoted'] : ['placed']), 'accepted', 'baking', 'decorating', 'packed', 'out_for_delivery', 'delivered'];
    const done = Object.fromEntries(o.history.map((x) => [x.status, x]));
    const dead = ['rejected', 'cancelled'].includes(o.status);
    $('#info').innerHTML = `${badge(o.status)}<h2>${esc(o.title)}</h2>${cakeSVG(c)}
      <p><b>${o.price ? '₹' + o.price : 'Price quote pending'}</b> · Payment: coming soon</p>
      ${isBakery && o.price ? `<small>Aapka payout (illustrative 80%): ₹${Math.round(o.price * 0.8)}</small>` : ''}
      <p>${[c.flavour, c.shape, c.weight + ' kg', c.tiers + ' tier', c.eggless ? 'Eggless' : '', ...c.toppings].filter(Boolean).map(esc).join(' · ')}</p>
      ${c.message ? `<p>✍️ "${esc(c.message)}"</p>` : ''}${c.notes ? `<p>📝 ${esc(c.notes)}</p>` : ''}${c.photo ? `<img class="ref" src="${esc(c.photo)}" alt="Reference design">` : ''}
      <p>📍 ${esc(o.address)}<br>📞 ${esc(isBakery ? o.customer.name + ', ' + o.phone : o.bakery.bakery.shopName + ', ' + o.bakery.phone)}<br>🕒 ${new Date(o.deliverAt).toLocaleString('en-IN')}</p>
      <ul class="timeline">${(dead ? o.history.map((x) => x.status) : flow).map((s) => `<li class="${done[s] ? 'done' : ''} ${s === o.status ? 'now' : ''}">${STATUS[s][0]} ${STATUS[s][1]}
        <small>${done[s] ? new Date(done[s].at).toLocaleString('en-IN') : ''} ${esc(done[s]?.note || '')}</small></li>`).join('')}</ul>`;

    if (!map) {
      map = makeMap($('#map'), o.location, 13);
      pin(shop, '🏪', map); pin(o.location, '🏠', map);
      L.polyline([[shop.lat, shop.lng], [o.location.lat, o.location.lng]], { dashArray: '6 8', color: '#d6336c' }).addTo(map);
      map.fitBounds([[shop.lat, shop.lng], [o.location.lat, o.location.lng]], { padding: [40, 40] });
    }
    const out = o.status === 'out_for_delivery';
    if (rider) rider.remove();
    rider = out && o.rider ? pin(o.rider, '🛵', map) : null;
    if (rider) {
      const d = map.distance([o.rider.lat, o.rider.lng], [o.location.lat, o.location.lng]) / 1000;
      $('#eta').textContent = `🛵 ${d.toFixed(1)} km door, andaazan ${Math.max(1, Math.ceil(d * 3))} min`;
    } else $('#eta').textContent = o.status === 'delivered' ? '🎉 Deliver ho gaya!' : 'Delivery nikalne par yahan live location dikhegi.';
    if (!out) stop();

    const next = dead ? [] : (isBakery
      ? { quote_requested: ['quoted', 'rejected'], quoted: ['rejected'], placed: ['accepted', 'rejected'], accepted: ['baking'], baking: ['decorating'], decorating: ['packed'], packed: ['out_for_delivery'], out_for_delivery: ['delivered'] }
      : { quote_requested: ['cancelled'], quoted: ['accepted', 'cancelled'], placed: ['cancelled'] })[o.status] || [];
    const label = { quoted: 'Price quote bhejein', rejected: 'Reject', cancelled: 'Cancel order', accepted: isBakery ? 'Order accept karein' : 'Quote accept karein' };
    $('#actions').innerHTML = (next.includes('quoted') ? '<input id="quote" type="number" min="100" placeholder="Price ₹">' : '')
      + next.map((s) => `<button class="btn ${['rejected', 'cancelled'].includes(s) ? 'alt' : ''}" data-s="${s}">${label[s] || STATUS[s][0] + ' ' + STATUS[s][1]}</button>`).join('')
      + (isBakery && out ? '<button class="btn" id="live">📡 Live GPS share</button><button class="btn alt" id="sim">▶ Demo delivery</button><small>GPS share karte waqt ye page khula rakhein.</small>' : '');
    $('#actions').querySelectorAll('[data-s]').forEach((b) => (b.onclick = async () => {
      if (['rejected', 'cancelled'].includes(b.dataset.s) && !confirm('Pakka?')) return;
      try { await api(`/orders/${orderId}/status`, { status: b.dataset.s, price: $('#quote')?.value }, 'PATCH'); await draw(); } catch (e) { toast(e.message); }
    }));
    if ($('#live')) $('#live').onclick = () => {
      stop();
      let last = 0;
      watch = navigator.geolocation.watchPosition((g) => {
        if (Date.now() - last < 4000) return;
        last = Date.now(); send({ lat: g.coords.latitude, lng: g.coords.longitude });
      }, () => toast('GPS permission chahiye'), { enableHighAccuracy: true });
      toast('Live location share ho rahi hai');
    };
    if ($('#sim')) $('#sim').onclick = () => {
      stop();
      let i = 0;
      sim = setInterval(() => {
        const t = ++i / 20;
        send({ lat: shop.lat + (o.location.lat - shop.lat) * t, lng: shop.lng + (o.location.lng - shop.lng) * t });
        if (i >= 20) stop();
      }, 1500);
    };
  };
  await draw();
  if (!root.isConnected) return;
  const es = new EventSource(`/api/orders/${orderId}/stream`); // live updates
  es.onmessage = () => draw().catch(() => {});
  cleanup.push(() => { es.close(); stop(); });
}
