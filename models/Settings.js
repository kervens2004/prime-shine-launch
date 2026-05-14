const mongoose = require("mongoose");

const SettingsSchema = new mongoose.Schema({
  prices: {
    basic: { type: Number, default: 40 },
    standard: { type: Number, default: 75 },
    premium: { type: Number, default: 100 }
  },
  squareLinks: {
    basic: { type: String, default: "" },
    standard: { type: String, default: "" },
    premium: { type: String, default: "" },
    tip: { type: String, default: "" }
  },
  business: {
    name: { type: String, default: "Prime Shine Car Wash Mobile" },
    phone: { type: String, default: "8483364638" },
    city: { type: String, default: "Weston, FL" }
  }
}, { timestamps: true });

module.exports = mongoose.model("Settings", SettingsSchema);
