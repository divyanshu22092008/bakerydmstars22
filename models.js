const { Schema, model } = require('mongoose');
const Loc = { lat: Number, lng: Number };
const ref = (name) => ({ type: Schema.Types.ObjectId, ref: name, index: true });

exports.User = model('User', new Schema({
  role: { type: String, enum: ['customer', 'bakery'], required: true },
  name: String,
  email: { type: String, unique: true, required: true },
  phone: String,
  passwordHash: { type: String, required: true, select: false },
  approved: { type: Boolean, default: true },
  bakery: {
    shopName: String, description: String, address: String, city: String, pincode: String,
    fssai: String, gstin: String, openTime: String, closeTime: String,
    radiusKm: Number, specialities: String, location: Loc,
  },
}, { timestamps: true }));

exports.Design = model('Design', new Schema({
  bakery: ref('User'),
  name: String, theme: String, flavour: String, description: String,
  pricePerKg: Number, color: String, image: String,
}, { timestamps: true }));

exports.Order = model('Order', new Schema({
  customer: ref('User'),
  bakery: ref('User'),
  design: { type: Schema.Types.ObjectId, ref: 'Design' },
  title: String,
  custom: Boolean,
  cake: {
    flavour: String, shape: String, weight: Number, tiers: Number, color: String,
    accent: String, toppings: [String], message: String, eggless: Boolean,
    notes: String, photo: String,
  },
  address: String, phone: String, location: Loc, deliverAt: Date,
  price: Number,
  status: String,
  history: [{ _id: false, status: String, note: String, at: Date }],
  rider: Loc,
  payment: { type: String, default: 'disabled' },
}, { timestamps: true }));
