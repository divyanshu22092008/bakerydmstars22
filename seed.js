// Demo data: sirf `npm run demo` me chalta hai
const bcrypt = require('bcryptjs');
const { User, Design } = require('./models');

module.exports = async () => {
  if (await User.countDocuments()) return;
  const passwordHash = await bcrypt.hash('demo1234', 12);
  const shop = (n, shopName, lat, lng) => User.create({
    role: 'bakery', name: 'Demo Owner', email: `bakery${n}@demo.com`, phone: '9000000000', passwordHash,
    bakery: {
      shopName, description: 'Demo partner bakery: fresh cakes, custom designs.', address: 'Demo address', city: 'New Delhi',
      pincode: '110001', fssai: '00000000000000', openTime: '09:00', closeTime: '21:00', radiusKm: 25,
      specialities: 'Theme cakes, eggless', location: { lat, lng },
    },
  });
  const a = await shop(1, 'Sweet Crumbs (Demo)', 28.6315, 77.2167);
  const b = await shop(2, 'Frosting House (Demo)', 28.5921, 77.2290);
  const d = (bakery, name, theme, flavour, pricePerKg, color) =>
    ({ bakery: bakery.id, name, theme, flavour, pricePerKg, color, description: `${theme} ke liye ${flavour} cake` });
  await Design.create([
    d(a, 'Confetti Party', 'Birthday', 'Vanilla', 600, '#f7a8c4'),
    d(a, 'Choco Overload', 'Birthday', 'Chocolate', 750, '#6b3e26'),
    d(a, 'Pearl Elegance', 'Wedding', 'Red Velvet', 1100, '#f6efe6'),
    d(a, 'Rainbow Unicorn', 'Kids', 'Strawberry', 850, '#c9a7f5'),
    d(b, 'Rose Romance', 'Anniversary', 'Red Velvet', 900, '#e2556f'),
    d(b, 'Galaxy Voyage', 'Kids', 'Blueberry', 950, '#4b4e9d'),
    d(b, 'Mango Sunshine', 'Festival', 'Mango', 700, '#ffc84a'),
    d(b, 'Office Cheers', 'Corporate', 'Butterscotch', 680, '#e0a458'),
  ]);
  await User.create({ role: 'customer', name: 'Demo Customer', email: 'customer@demo.com', phone: '9000000001', passwordHash });
};
