require("dotenv").config();

const express = require("express");
const mongoose = require("mongoose");
const session = require("express-session");
const MongoStore = require("connect-mongo");
const path = require("path");
const bcrypt = require("bcryptjs");

const Admin = require("./models/Admin");
const Customer = require("./models/Customer");
const Wash = require("./models/Wash");
const Settings = require("./models/Settings");
const { requireAdmin } = require("./middleware/auth");
const { scheduleCustomerMonthlyWashes, generateUpcomingSchedules } = require("./routes/scheduler");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: "15mb" }));
app.use(express.urlencoded({ extended: true, limit: "15mb" }));
app.use(express.static(path.join(__dirname, "public")));

async function ensureDefaults() {
  const password = process.env.ADMIN_PASSWORD || "admin123";
  let admin = await Admin.findOne();
  if (!admin) {
    await Admin.create({ passwordHash: await bcrypt.hash(password, 10) });
    console.log("Default admin created");
  }

  let settings = await Settings.findOne();
  if (!settings) {
    await Settings.create({
      prices: { basic: 40, standard: 75, premium: 100 },
      squareLinks: { basic: "", standard: "", premium: "", tip: "" },
      business: { name: "Prime Shine Car Wash Mobile", phone: "8483364638", city: "Weston, FL" }
    });
  }
}

async function start() {
  if (!process.env.MONGODB_URI) {
    console.error("Missing MONGODB_URI");
    process.exit(1);
  }

  await mongoose.connect(process.env.MONGODB_URI);
  await ensureDefaults();

  app.use(session({
    secret: process.env.SESSION_SECRET || "change-this-secret",
    resave: false,
    saveUninitialized: false,
    store: MongoStore.create({ mongoUrl: process.env.MONGODB_URI }),
    cookie: {
      httpOnly: true,
      secure: false,
      sameSite: "lax",
      maxAge: 1000 * 60 * 60 * 24 * 7
    }
  }));

  app.get("/", (req, res) => {
    if (req.session.adminId) return res.redirect("/admin.html");
    res.sendFile(path.join(__dirname, "public", "login.html"));
  });

  app.post("/api/login", async (req, res) => {
    const admin = await Admin.findOne();
    const ok = admin && await bcrypt.compare(req.body.password || "", admin.passwordHash);
    if (!ok) return res.status(401).json({ error: "Wrong password" });
    req.session.adminId = admin._id.toString();
    res.json({ ok: true });
  });

  app.post("/api/logout", requireAdmin, (req, res) => {
    req.session.destroy(() => res.json({ ok: true }));
  });

  app.get("/api/me", requireAdmin, (req, res) => res.json({ ok: true }));

  app.get("/api/settings", requireAdmin, async (req, res) => {
    res.json(await Settings.findOne());
  });

  app.put("/api/settings", requireAdmin, async (req, res) => {
    const settings = await Settings.findOne();
    if (req.body.prices) settings.prices = req.body.prices;
    if (req.body.squareLinks) settings.squareLinks = req.body.squareLinks;
    if (req.body.business) settings.business = req.body.business;
    await settings.save();
    res.json(settings);
  });

  app.put("/api/admin/password", requireAdmin, async (req, res) => {
    if (!req.body.newPassword || req.body.newPassword.length < 6) {
      return res.status(400).json({ error: "Password must be at least 6 characters" });
    }
    const admin = await Admin.findById(req.session.adminId);
    admin.passwordHash = await bcrypt.hash(req.body.newPassword, 10);
    await admin.save();
    res.json({ ok: true });
  });

  app.get("/api/customers", requireAdmin, async (req, res) => {
    res.json(await Customer.find().sort({ createdAt: -1 }));
  });

  app.post("/api/customers", requireAdmin, async (req, res) => {
    const customer = await Customer.create(req.body);
    const created = await scheduleCustomerMonthlyWashes(customer, 6);
    res.json({ customer, created });
  });

  app.put("/api/customers/:id", requireAdmin, async (req, res) => {
    const customer = await Customer.findByIdAndUpdate(req.params.id, req.body, { new: true });
    const created = customer ? await scheduleCustomerMonthlyWashes(customer, 6) : 0;
    res.json({ customer, created });
  });

  app.delete("/api/customers/:id", requireAdmin, async (req, res) => {
    await Customer.findByIdAndDelete(req.params.id);
    await Wash.deleteMany({ customerId: req.params.id });
    res.json({ ok: true });
  });

  app.get("/api/washes", requireAdmin, async (req, res) => {
    const query = {};
    const filter = req.query.filter;
    const today = new Date();
    const startToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const endToday = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);

    if (filter === "today") query.date = { $gte: startToday, $lt: endToday };
    if (filter === "scheduled") query.status = "scheduled";
    if (filter === "completed") query.status = "completed";

    res.json(await Wash.find(query).populate("customerId").sort({ date: 1, time: 1 }));
  });

  app.get("/api/today", requireAdmin, async (req, res) => {
    const today = new Date();
    const startToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const endToday = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
    res.json(await Wash.find({ date: { $gte: startToday, $lt: endToday }, status: { $ne: "completed" } })
      .populate("customerId")
      .sort({ time: 1 }));
  });

  app.post("/api/washes/:id/complete", requireAdmin, async (req, res) => {
    const wash = await Wash.findByIdAndUpdate(req.params.id, {
      status: "completed",
      completedAt: new Date(),
      tipAmount: Number(req.body.tipAmount || 0),
      signatureDataUrl: req.body.signatureDataUrl,
      notes: req.body.notes
    }, { new: true }).populate("customerId");
    res.json(wash);
  });

  app.delete("/api/washes/:id", requireAdmin, async (req, res) => {
    await Wash.findByIdAndDelete(req.params.id);
    res.json({ ok: true });
  });

  app.post("/api/schedules/generate", requireAdmin, async (req, res) => {
    const created = await generateUpcomingSchedules(Number(req.body.monthsAhead || 6));
    res.json({ created });
  });

  app.post("/api/reminders/:washId/send", requireAdmin, async (req, res) => {
    const wash = await Wash.findById(req.params.washId).populate("customerId");
    if (!wash || !wash.customerId) return res.status(404).json({ error: "Wash not found" });

    const customer = wash.customerId;
    const car = customer.cars.id(wash.carId);
    const message = `Hi ${customer.name}, this is Prime Shine Car Wash. Your ${car?.name || "vehicle"} wash ${wash.slot}/2 is scheduled for ${wash.date.toLocaleDateString()} at ${wash.time}. Please reply YES to confirm.`;

    if (!process.env.TWILIO_ACCOUNT_SID || !process.env.TWILIO_AUTH_TOKEN || !process.env.TWILIO_PHONE_NUMBER) {
      return res.json({ sent: false, message, warning: "Twilio not configured" });
    }

    const twilio = require("twilio")(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
    await twilio.messages.create({ body: message, from: process.env.TWILIO_PHONE_NUMBER, to: customer.phone });
    res.json({ sent: true, message });
  });

  app.listen(PORT, () => console.log(`Prime Shine running on port ${PORT}`));
}

start().catch(err => {
  console.error(err);
  process.exit(1);
});
