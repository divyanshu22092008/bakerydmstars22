/* bakery owner: apne designs */
async function myDesignsPage() {
  const list = await api('/designs?bakery=' + me._id);
  app.innerHTML = `<h2>🎨 Mere designs</h2>
  <form class="card">
    <div class="grid2">
      ${field('Design ka naam', 'name', 'required maxlength="60"')}
      ${field('Price per kg (₹)', 'pricePerKg', 'type="number" min="100" max="20000" required')}
      <label>Theme<select name="theme">${opts(OPTIONS.themes)}</select></label>
      <label>Flavour<select name="flavour">${opts(OPTIONS.flavours)}</select></label>
      <label>Colour<input type="color" name="color" value="#f7a8c4"></label>
      <label>Photo (optional)<input type="file" name="file" accept="image/jpeg,image/png,image/webp"></label>
    </div>
    <label>Description<textarea name="description" maxlength="300"></textarea></label>
    <button class="btn" type="submit">+ Design add karein</button>
  </form>
  <div class="cards">${list.map((d) => `<article class="card">${art(d)}<h3>${esc(d.name)}</h3><p>${esc(d.theme)} · ${esc(d.flavour)} · ₹${d.pricePerKg}/kg</p>
    <button class="btn alt" data-id="${d._id}">Delete</button></article>`).join('') || '<p>Pehla design add karein 👆</p>'}</div>`;
  onSubmit($('form'), async ({ file, ...d }) => {
    await api('/designs', { ...d, image: await shrink(file) });
    toast('Design add ho gaya'); render();
  });
  app.querySelectorAll('[data-id]').forEach((b) => (b.onclick = async () => {
    if (!confirm('Delete karein?')) return;
    try { await api('/designs/' + b.dataset.id, null, 'DELETE'); render(); } catch (e) { toast(e.message); }
  }));
}
