require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const apiRoutes = require('./routes/api');
const { resolveUser } = require('./middleware/userContext');

const app = express();
const PORT = process.env.PORT || 4000;

app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors());
app.use(express.json());
app.use(morgan('dev'));

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
});
app.use('/api', limiter);
app.use(resolveUser);

app.use(express.static(path.join(__dirname, '../public')));
app.use('/api', apiRoutes);

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', project: 'Cyber Trolling Detection Platform', timestamp: new Date().toISOString() });
});

app.listen(PORT, () => {
  console.log(`Cyber Trolling Detection Platform running on http://localhost:${PORT}`);
});
