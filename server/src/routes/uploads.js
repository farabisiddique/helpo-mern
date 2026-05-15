const express = require('express');
const requireAuth = require('../middleware/requireAuth');
const { upload } = require('../middleware/upload');

const router = express.Router();

// POST /api/uploads — single image, field name "file".
// Returns { url } where url is the public path the static handler serves
// (e.g. "/uploads/1715179200000-a3f9...png").
router.post('/', requireAuth, (req, res, next) => {
  upload.single('file')(req, res, (err) => {
    if (err) {
      const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      return res.status(status).json({ error: err.message });
    }
    if (!req.file) return res.status(400).json({ error: 'No file uploaded (expected field "file")' });
    return res.status(201).json({ url: `/uploads/${req.file.filename}` });
  });
});

module.exports = router;
