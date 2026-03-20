import express from 'express';
import * as path from 'path';
import { serveIntelPage } from './routes/intel-page';
import apiRouter from './routes/api';
import tilesRouter from './routes/tiles';

const app = express();
const PORT = parseInt(process.env.PORT || '3000', 10);

// When installed as a package, IITC_DIR points to the consumer's iitc/ directory.
// Falls back to ./iitc relative to the process working directory.
const iitcDir = process.env.IITC_DIR ?? path.join(process.cwd(), 'iitc');

app.use(express.json());

// Serve the mock intel page
app.get('/', serveIntelPage);

// Serve the IITC built script
app.use('/iitc', express.static(iitcDir));

// Serve plugins (static; primarily for debugging — plugins are also inlined by serveIntelPage)
app.use('/plugin', express.static(process.env.IITC_PLUGINS_DIR ?? path.join(process.cwd(), 'plugins')));

// OSM tile proxy (used by Playwright to redirect basemap tile requests)
app.use('/tiles', tilesRouter);

// Mock Ingress API endpoints
app.use('/r', apiRouter);

app.listen(PORT, () => {
  console.log(`Mock IITC server running at http://localhost:${PORT}`);
});

export default app;
