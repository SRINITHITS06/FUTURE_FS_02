require("dotenv").config();
const express = require("express");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const path = require("path");

const app = express();
app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

const leadSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  company: { type: String, trim: true, default: "" },
  email: { type: String, required: true, trim: true, lowercase: true },
  phone: { type: String, trim: true, default: "" },
  service: { type: String, trim: true, default: "" },
  source: { type: String, trim: true, default: "Website" },
  status: { type: String, enum: ["New", "Contacted", "Qualified", "Converted", "Lost"], default: "New" },
  priority: { type: String, enum: ["Low", "Medium", "High"], default: "Medium" },
  notes: [{ text: String, createdAt: { type: Date, default: Date.now } }],
  followUps: [{ text: String, dueDate: Date, completed: { type: Boolean, default: false }, createdAt: { type: Date, default: Date.now } }]
}, { timestamps: true });

const Lead = mongoose.model("Lead", leadSchema);

const adminSchema = new mongoose.Schema({
  name: String,
  email: { type: String, unique: true, lowercase: true },
  passwordHash: String
});
const Admin = mongoose.model("Admin", adminSchema);

function auth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ message: "Please log in." });
  try {
    req.admin = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ message: "Session expired. Please log in again." });
  }
}

app.post("/api/auth/login", async (req, res) => {
  try {
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");
    const admin = await Admin.findOne({ email });
    if (!admin || !(await bcrypt.compare(password, admin.passwordHash))) {
      return res.status(401).json({ message: "Invalid email or password." });
    }
    const token = jwt.sign({ id: admin._id, email: admin.email, name: admin.name }, process.env.JWT_SECRET, { expiresIn: "8h" });
    res.json({ token, admin: { name: admin.name, email: admin.email } });
  } catch (err) {
    res.status(500).json({ message: "Login failed." });
  }
});

app.get("/api/auth/me", auth, async (req, res) => {
  res.json({ admin: { name: req.admin.name, email: req.admin.email } });
});

app.get("/api/leads", auth, async (req, res) => {
  try {
    const { search = "", status = "All", priority = "All" } = req.query;
    const filter = {};
    if (status !== "All") filter.status = status;
    if (priority !== "All") filter.priority = priority;
    if (search) {
      const rx = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      filter.$or = [{ name: rx }, { company: rx }, { email: rx }, { phone: rx }, { service: rx }];
    }
    const leads = await Lead.find(filter).sort({ createdAt: -1 }).lean();
    res.json(leads);
  } catch {
    res.status(500).json({ message: "Could not fetch leads." });
  }
});

app.post("/api/leads", auth, async (req, res) => {
  try {
    const { name, email } = req.body;
    if (!name || !email) return res.status(400).json({ message: "Name and email are required." });
    const lead = await Lead.create(req.body);
    res.status(201).json(lead);
  } catch (err) {
    res.status(400).json({ message: err.message || "Could not create lead." });
  }
});

app.put("/api/leads/:id", auth, async (req, res) => {
  try {
    const allowed = ["name", "company", "email", "phone", "service", "source", "status", "priority"];
    const update = {};
    allowed.forEach(k => { if (req.body[k] !== undefined) update[k] = req.body[k]; });
    const lead = await Lead.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true });
    if (!lead) return res.status(404).json({ message: "Lead not found." });
    res.json(lead);
  } catch (err) {
    res.status(400).json({ message: err.message || "Could not update lead." });
  }
});

app.delete("/api/leads/:id", auth, async (req, res) => {
  try {
    const lead = await Lead.findByIdAndDelete(req.params.id);
    if (!lead) return res.status(404).json({ message: "Lead not found." });
    res.json({ message: "Lead deleted." });
  } catch {
    res.status(400).json({ message: "Invalid lead ID." });
  }
});

app.post("/api/leads/:id/notes", auth, async (req, res) => {
  try {
    const text = String(req.body.text || "").trim();
    if (!text) return res.status(400).json({ message: "Enter a note." });
    const lead = await Lead.findByIdAndUpdate(req.params.id, { $push: { notes: { text } } }, { new: true });
    if (!lead) return res.status(404).json({ message: "Lead not found." });
    res.json(lead);
  } catch {
    res.status(400).json({ message: "Could not add note." });
  }
});

app.post("/api/leads/:id/followups", auth, async (req, res) => {
  try {
    const text = String(req.body.text || "").trim();
    if (!text) return res.status(400).json({ message: "Enter a follow-up task." });
    const dueDate = req.body.dueDate ? new Date(req.body.dueDate) : null;
    const lead = await Lead.findByIdAndUpdate(req.params.id, { $push: { followUps: { text, dueDate } } }, { new: true });
    if (!lead) return res.status(404).json({ message: "Lead not found." });
    res.json(lead);
  } catch {
    res.status(400).json({ message: "Could not add follow-up." });
  }
});

app.patch("/api/leads/:id/followups/:followupId", auth, async (req, res) => {
  try {
    const lead = await Lead.findOneAndUpdate(
      { _id: req.params.id, "followUps._id": req.params.followupId },
      { $set: { "followUps.$.completed": Boolean(req.body.completed) } },
      { new: true }
    );
    if (!lead) return res.status(404).json({ message: "Follow-up not found." });
    res.json(lead);
  } catch {
    res.status(400).json({ message: "Could not update follow-up." });
  }
});

app.post("/api/contact", async (req, res) => {
  try {
    const { name, email, phone, service, message } = req.body;
    if (!name || !email) return res.status(400).json({ message: "Name and email are required." });
    const lead = await Lead.create({
      name, email, phone, service, source: "Website contact form",
      notes: message ? [{ text: message }] : []
    });
    res.status(201).json({ message: "Thanks! Your enquiry has been submitted.", leadId: lead._id });
  } catch {
    res.status(500).json({ message: "Could not submit your enquiry." });
  }
});

app.get("/api/dashboard", auth, async (req, res) => {
  try {
    const [total, grouped, recent, pending] = await Promise.all([
      Lead.countDocuments(),
      Lead.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
      Lead.find().sort({ createdAt: -1 }).limit(5).select("name company email status createdAt"),
      Lead.aggregate([{ $unwind: "$followUps" }, { $match: { "followUps.completed": false } }, { $count: "count" }])
    ]);
    const stats = { total, New: 0, Contacted: 0, Qualified: 0, Converted: 0, Lost: 0 };
    grouped.forEach(x => { stats[x._id] = x.count; });
    res.json({ stats, recent, pendingFollowUps: pending[0]?.count || 0 });
  } catch {
    res.status(500).json({ message: "Could not load dashboard." });
  }
});

async function start() {
  if (!process.env.MONGODB_URI || !process.env.JWT_SECRET) {
    console.error("Missing MONGODB_URI or JWT_SECRET. Copy .env.example to .env and configure it.");
    process.exit(1);
  }
  await mongoose.connect(process.env.MONGODB_URI);
  const email = String(process.env.ADMIN_EMAIL || "admin@example.com").toLowerCase();
  const existing = await Admin.findOne({ email });
if (!existing) {
  const passwordHash = await bcrypt.hash(process.env.ADMIN_PASSWORD || "ChangeMe123!", 12);
  await Admin.create({
    name: process.env.ADMIN_NAME || "Srinithi TS",
    email,
    passwordHash
  });
} else {
  existing.name = process.env.ADMIN_NAME || "Srinithi TS";
  await existing.save();
}
  const port = process.env.PORT || 5000;
  app.listen(port, () => console.log(`BlueDesk CRM running at http://localhost:${port}`));
}

start().catch(err => {
  console.error("Startup failed:", err.message);
  process.exit(1);
});
