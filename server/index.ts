import express from 'express';
import * as path from 'path';
import { serveIntelPage } from './routes/intel-page';
import apiRouter from './routes/api';

const app = express();
const PORT = parseInt(process.env.PORT || '3000', 10);

app.use(express.json());

// Serve the mock intel page
app.get('/', serveIntelPage);

// Serve the IITC built script
app.use('/iitc', express.static(path.join(__dirname, '../iitc')));

// Serve plugins
app.use('/plugin', express.static(path.join(__dirname, '../plugins')));

// Mock Ingress API endpoints
app.use('/r', apiRouter);

app.listen(PORT, () => {
  console.log(`Mock IITC server running at http://localhost:${PORT}`);
});

export default app;
