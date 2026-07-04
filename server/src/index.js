require('dotenv').config();
const dns = require('dns');
// Some networks (corporate, shared, certain ISPs) block or break the SRV record
// lookups that mongodb+srv:// URIs require. Force public DNS so Atlas connects.
dns.setServers(['8.8.8.8', '1.1.1.1']);

const http = require('http');
const path = require('path');
const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const connectDB = require('./config/db');
const healthRouter = require('./routes/health');
const authRouter = require('./routes/auth');
const ordersRouter = require('./routes/orders');
const bidsRouter = require('./routes/bids');
const usersRouter = require('./routes/users');
const reviewsRouter = require('./routes/reviews');
const notificationsRouter = require('./routes/notifications');
const uploadsRouter = require('./routes/uploads');
const chatRouter = require('./routes/chat');
const adminRouter = require('./routes/admin');
const categoriesRouter = require('./routes/categories');
const skillsRouter = require('./routes/skills');
const walletRouter = require('./routes/wallet');
const publicRouter = require('./routes/public');
const geoRouter = require('./routes/geo');
const mailer = require('./lib/mailer');
const socketServer = require('./lib/socketServer');

mailer.init();

const app = express();

app.use(cors({ origin: process.env.CLIENT_ORIGIN || '*', credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));

app.use('/api/health', healthRouter);
app.use('/api/auth', authRouter);
app.use('/api/orders', ordersRouter);
app.use('/api', bidsRouter);
app.use('/api/users', usersRouter);
app.use('/api', reviewsRouter);
app.use('/api/notifications', notificationsRouter);
app.use('/api/uploads', uploadsRouter);
app.use('/api/chat', chatRouter);
app.use('/api/admin', adminRouter);
app.use('/api/categories', categoriesRouter);
app.use('/api/skills', skillsRouter);
app.use('/api/wallet', walletRouter);
app.use('/api/geo', geoRouter);
app.use('/api', publicRouter);

// Serve uploaded files at /uploads/<filename>. Path is intentionally OUTSIDE
// the /api prefix so it's a plain static URL the browser can use in <img src>.
app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads')));

app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

app.use((err, req, res, _next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.message || 'Server error' });
});

const PORT = process.env.PORT || 5000;

connectDB(process.env.MONGO_URI).catch((err) => {
  console.warn('[mongo] connection failed:', err.message);
  console.warn('[mongo] server will continue running without a database connection');
});

// Socket.IO has to attach to the underlying HTTP server (not the Express app)
// so its websocket upgrade handshake can intercept requests before Express.
const httpServer = http.createServer(app);
socketServer.init(httpServer);

httpServer.listen(PORT, () => {
  console.log(`[server] listening on http://localhost:${PORT}`);
});
