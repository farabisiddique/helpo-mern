const express = require('express');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const Admin = require('../models/Admin');
const Setting = require('../models/Setting');
const Category = require('../models/Category');
const Skill = require('../models/Skill');
const { DEFAULT_PLATFORM_FEE_PERCENT, DEFAULT_MIN_WITHDRAWAL_AMOUNT } = require('../lib/settings');
const User = require('../models/User');
const Order = require('../models/Order');
const Bid = require('../models/Bid');
const Review = require('../models/Review');
const Message = require('../models/Message');
const ChatThread = require('../models/ChatThread');
const requireAdmin = require('../middleware/requireAdmin');

const router = express.Router();

function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}
function escapeRegex(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function signAdminToken(adminId) {
  return jwt.sign({ sub: adminId.toString(), kind: 'admin' }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
}

// ============================================================
// Auth
// ============================================================

router.post('/auth/login', async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) return res.status(400).json({ error: 'email and password are required' });

    const admin = await Admin.findOne({ email: email.toLowerCase().trim() }).select('+passwordHash');
    if (!admin || !(await admin.comparePassword(password))) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const token = signAdminToken(admin._id);
    return res.json({ token, admin: admin.toPublicJSON() });
  } catch (err) {
    next(err);
  }
});

router.get('/auth/me', requireAdmin, async (req, res, next) => {
  try {
    const admin = await Admin.findById(req.adminId);
    if (!admin) return res.status(401).json({ error: 'Admin no longer exists' });
    return res.json({ admin: admin.toPublicJSON() });
  } catch (err) {
    next(err);
  }
});

// ============================================================
// Dashboard stats
// ============================================================

router.get('/stats', requireAdmin, async (req, res, next) => {
  try {
    const [
      userCount,
      newUsers7d,
      orderTotals,
      bidTotals,
      reviewAgg,
      threadCount,
      messageCount,
      ordersByCategory,
    ] = await Promise.all([
      User.countDocuments({}),
      User.countDocuments({ createdAt: { $gte: new Date(Date.now() - 7 * 86400 * 1000) } }),
      Order.aggregate([{ $group: { _id: '$status', count: { $sum: 1 }, gross: { $sum: { $ifNull: ['$agreedCommission', 0] } } } }]),
      Bid.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      Review.aggregate([{ $group: { _id: null, avg: { $avg: '$rating' }, count: { $sum: 1 } } }]),
      ChatThread.countDocuments({}),
      Message.countDocuments({}),
      Order.aggregate([
        { $match: { category: { $ne: '' } } },
        { $group: { _id: '$category', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 10 },
      ]),
    ]);

    const ordersByStatus = Object.fromEntries(orderTotals.map((r) => [r._id, r.count]));
    const grossByStatus = Object.fromEntries(orderTotals.map((r) => [r._id, r.gross]));
    const bidsByStatus = Object.fromEntries(bidTotals.map((r) => [r._id, r.count]));
    const reviewRow = reviewAgg[0] || { avg: 0, count: 0 };

    return res.json({
      users: { total: userCount, newLast7Days: newUsers7d },
      orders: {
        total: orderTotals.reduce((a, r) => a + r.count, 0),
        byStatus: ordersByStatus,
        agreedCommissionByStatus: grossByStatus,
      },
      bids: {
        total: bidTotals.reduce((a, r) => a + r.count, 0),
        byStatus: bidsByStatus,
      },
      reviews: {
        total: reviewRow.count,
        avgRating: reviewRow.avg ? Number(reviewRow.avg.toFixed(2)) : 0,
      },
      chat: { threads: threadCount, messages: messageCount },
      ordersByCategory: ordersByCategory.map((r) => ({ category: r._id, count: r.count })),
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================
// Settings (singleton — key='global')
// ============================================================

router.get('/settings', requireAdmin, async (req, res, next) => {
  try {
    const doc = await Setting.findOneAndUpdate(
      { key: 'global' },
      { $setOnInsert: { key: 'global' } },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );
    return res.json({
      settings: {
        platformFeePercent: doc.platformFeePercent,
        minWithdrawalAmount: doc.minWithdrawalAmount,
      },
      defaults: {
        platformFeePercent: DEFAULT_PLATFORM_FEE_PERCENT,
        minWithdrawalAmount: DEFAULT_MIN_WITHDRAWAL_AMOUNT,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/settings', requireAdmin, async (req, res, next) => {
  try {
    const updates = {};
    if (req.body.platformFeePercent !== undefined) {
      const n = Number(req.body.platformFeePercent);
      if (!Number.isFinite(n) || n < 0 || n > 100) {
        return res.status(400).json({ error: 'platformFeePercent must be between 0 and 100' });
      }
      updates.platformFeePercent = n;
    }
    if (req.body.minWithdrawalAmount !== undefined) {
      const n = Number(req.body.minWithdrawalAmount);
      if (!Number.isFinite(n) || n < 0) {
        return res.status(400).json({ error: 'minWithdrawalAmount must be a non-negative number' });
      }
      updates.minWithdrawalAmount = n;
    }
    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'No valid fields to update' });
    }
    const doc = await Setting.findOneAndUpdate(
      { key: 'global' },
      { $set: updates },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );
    return res.json({
      settings: {
        platformFeePercent: doc.platformFeePercent,
        minWithdrawalAmount: doc.minWithdrawalAmount,
      },
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================
// Categories CRUD
// ============================================================

router.get('/categories', requireAdmin, async (req, res, next) => {
  try {
    // Admins see ALL categories, including inactive and pending.
    const cats = await Category.find({})
      .sort({ pending: -1, sortOrder: 1, name: 1 })
      .populate('proposedBy', 'name email avatarUrl')
      .lean();
    return res.json({ categories: cats });
  } catch (err) {
    next(err);
  }
});

// Approve a pending category. Flips pending=false + active=true.
router.post('/categories/:id/approve', requireAdmin, async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid id' });
    const cat = await Category.findById(req.params.id);
    if (!cat) return res.status(404).json({ error: 'Category not found' });
    if (!cat.pending) return res.status(400).json({ error: 'Category is not pending' });
    cat.pending = false;
    cat.active = true;
    await cat.save();
    return res.json({ category: cat });
  } catch (err) {
    next(err);
  }
});

router.post('/categories', requireAdmin, async (req, res, next) => {
  try {
    const { slug, name, description, iconName, sortOrder, active } = req.body || {};
    if (!slug || !name) return res.status(400).json({ error: 'slug and name are required' });

    const cleanSlug = String(slug).toLowerCase().trim().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '');
    if (!cleanSlug) return res.status(400).json({ error: 'slug must contain at least one letter or number' });

    const exists = await Category.findOne({ slug: cleanSlug });
    if (exists) return res.status(409).json({ error: 'A category with that slug already exists' });

    const cat = await Category.create({
      slug: cleanSlug,
      name: String(name).trim(),
      description: description ? String(description).trim() : '',
      iconName: iconName ? String(iconName).trim() : '',
      sortOrder: Number(sortOrder) || 0,
      active: active !== false,
    });
    return res.status(201).json({ category: cat });
  } catch (err) {
    next(err);
  }
});

router.patch('/categories/:id', requireAdmin, async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid id' });
    const updates = {};
    for (const key of ['name', 'description', 'iconName', 'sortOrder', 'active']) {
      if (req.body[key] !== undefined) updates[key] = req.body[key];
    }
    // slug is intentionally NOT mutable — it's referenced by Order.category.
    const cat = await Category.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true });
    if (!cat) return res.status(404).json({ error: 'Category not found' });
    return res.json({ category: cat });
  } catch (err) {
    next(err);
  }
});

router.delete('/categories/:id', requireAdmin, async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid id' });
    const cat = await Category.findById(req.params.id);
    if (!cat) return res.status(404).json({ error: 'Category not found' });

    // Orders reference category as a plain string — historical labels stay.
    // But user profiles use this slug as a tag in `categories[]`; pull it
    // from every profile so we don't leave dead references.
    const slug = cat.slug;
    await cat.deleteOne();
    await User.updateMany({ categories: slug }, { $pull: { categories: slug } });

    return res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// ============================================================
// Skills CRUD (mirrors Categories)
// ============================================================

router.get('/skills', requireAdmin, async (req, res, next) => {
  try {
    const skills = await Skill.find({})
      .sort({ pending: -1, sortOrder: 1, name: 1 })
      .populate('proposedBy', 'name email avatarUrl')
      .lean();
    return res.json({ skills });
  } catch (err) {
    next(err);
  }
});

router.post('/skills', requireAdmin, async (req, res, next) => {
  try {
    const { slug, name, description, sortOrder, active } = req.body || {};
    if (!slug || !name) return res.status(400).json({ error: 'slug and name are required' });
    const cleanSlug = String(slug).toLowerCase().trim().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '');
    if (!cleanSlug) return res.status(400).json({ error: 'slug must contain at least one letter or number' });

    const exists = await Skill.findOne({ slug: cleanSlug });
    if (exists) return res.status(409).json({ error: 'A skill with that slug already exists' });

    const skill = await Skill.create({
      slug: cleanSlug,
      name: String(name).trim(),
      description: description ? String(description).trim() : '',
      sortOrder: Number(sortOrder) || 0,
      active: active !== false,
    });
    return res.status(201).json({ skill });
  } catch (err) {
    next(err);
  }
});

router.patch('/skills/:id', requireAdmin, async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid id' });
    const updates = {};
    for (const key of ['name', 'description', 'sortOrder', 'active']) {
      if (req.body[key] !== undefined) updates[key] = req.body[key];
    }
    const skill = await Skill.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true });
    if (!skill) return res.status(404).json({ error: 'Skill not found' });
    return res.json({ skill });
  } catch (err) {
    next(err);
  }
});

router.delete('/skills/:id', requireAdmin, async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid id' });
    const skill = await Skill.findById(req.params.id);
    if (!skill) return res.status(404).json({ error: 'Skill not found' });
    const slug = skill.slug;
    await skill.deleteOne();
    // Pull from every profile that listed this slug.
    await User.updateMany({ skills: slug }, { $pull: { skills: slug } });
    return res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post('/skills/:id/approve', requireAdmin, async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid id' });
    const skill = await Skill.findById(req.params.id);
    if (!skill) return res.status(404).json({ error: 'Skill not found' });
    if (!skill.pending) return res.status(400).json({ error: 'Skill is not pending' });
    skill.pending = false;
    skill.active = true;
    await skill.save();
    return res.json({ skill });
  } catch (err) {
    next(err);
  }
});

// ============================================================
// Users + Orders listings (read-only for now)
// ============================================================

router.get('/users', requireAdmin, async (req, res, next) => {
  try {
    const { q } = req.query;
    const filter = {};
    if (q) {
      const re = new RegExp(escapeRegex(q), 'i');
      filter.$or = [{ name: re }, { email: re }];
    }
    const users = await User.find(filter).sort({ createdAt: -1 }).limit(200).lean();
    return res.json({
      users: users.map((u) => ({
        id: u._id,
        email: u.email,
        name: u.name,
        designation: u.designation,
        location: u.location,
        emailVerified: u.emailVerified,
        hasGoogle: !!u.googleId,
        avatarUrl: u.avatarUrl,
        createdAt: u.createdAt,
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/orders', requireAdmin, async (req, res, next) => {
  try {
    const { q, status } = req.query;
    const filter = {};
    if (status) filter.status = status;
    if (q) {
      const re = new RegExp(escapeRegex(q), 'i');
      filter.$or = [{ title: re }, { description: re }];
    }
    const orders = await Order.find(filter)
      .sort({ createdAt: -1 })
      .limit(200)
      .populate('seekerId', 'name email')
      .populate('helperId', 'name email')
      .lean();
    return res.json({ orders });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
