const mongoose = require("mongoose");

const CarSchema = new mongoose.Schema({
  name: { type: String, required: true },
  color: String,
  plate: String
});

const CustomerSchema = new mongoose.Schema({
  name: { type: String, required: true },
  phone: String,
  email: String,
  address: String,
  membership: { type: String, enum: ["basic", "standard", "premium"], required: true },
  startDate: { type: Date, required: true },
  status: { type: String, enum: ["active", "paused", "cancelled"], default: "active" },
  notes: String,
  cars: [CarSchema]
}, { timestamps: true });

module.exports = mongoose.model("Customer", CustomerSchema);
