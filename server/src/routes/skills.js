const express = require('express');
const Skill = require('../models/Skill');
const requireAuth = require('../middleware/requireAuth');

const router = express.Router();

function slugify(s) {
  return String(s)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

// Public list — approved + active only.
router.get('/', async (req, res, next) => {
  try {
    const skills = await Skill.find({ active: true, pending: { $ne: true } })
      .sort({ sortOrder: 1, name: 1 })
      .select('slug name description sortOrder')
      .lean();
    return res.json({ skills });
  } catch (err) {
    next(err);
  }
});

// User proposal — creates a pending Skill. Mirrors POST /api/categories.
router.post('/', requireAuth, async (req, res, next) => {
  try {
    const name = (req.body?.name || '').trim();
    if (!name) return res.status(400).json({ error: 'name is required' });
    if (name.length > 80) return res.status(400).json({ error: 'name is too long' });

    const slug = slugify(name);
    if (!slug) return res.status(400).json({ error: 'name must contain a letter or number' });

    const existing = await Skill.findOne({ slug });
    if (existing) return res.json({ skill: existing });

    const skill = await Skill.create({
      slug,
      name,
      pending: true,
      active: false,
      proposedBy: req.userId,
    });
    return res.status(201).json({ skill });
  } catch (err) {
    next(err);
  }
});

// Resolve slugs → metadata for the profile-edit chip rendering.
// Pending skills are only revealed to the user who proposed them.
router.get('/mine', requireAuth, async (req, res, next) => {
  try {
    const raw = String(req.query.slugs || '').trim();
    if (!raw) return res.json({ skills: [] });
    const slugs = raw.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 100);
    const skills = await Skill.find({ slug: { $in: slugs } })
      .select('slug name description sortOrder pending active proposedBy')
      .lean();
    const filtered = skills.filter((s) => {
      if (!s.pending) return true;
      return s.proposedBy?.toString() === req.userId;
    });
    return res.json({ skills: filtered });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
