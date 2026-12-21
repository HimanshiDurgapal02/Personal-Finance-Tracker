const swaggerJsdoc = require('swagger-jsdoc');
const swaggerUi = require('swagger-ui-express');

const options = {
  definition: {
    openapi: '3.0.3',
    info: {
      title: 'Personal Finance Tracker API',
      version: '1.0.0',
      description:
        'REST API for the Full Stack Personal Finance Tracker assignment. ' +
        'Authentication uses JWT bearer tokens; RBAC roles are `admin`, `user` and `read-only`.',
      license: { name: 'MIT' },
    },
    servers: [{ url: '/', description: 'Current host' }],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'Paste the token returned by /api/auth/login',
        },
      },
    },
    security: [{ bearerAuth: [] }],
    tags: [
      { name: 'Auth', description: 'Registration, login, profile' },
      { name: 'Transactions', description: 'CRUD + search/filter/pagination' },
      { name: 'Analytics', description: 'Dashboard aggregates (cached 15 min)' },
      { name: 'Categories', description: 'Category list (cached 1 hour)' },
      { name: 'Users', description: 'User management (admin only)' },
      { name: 'Metrics', description: 'Cache performance metrics' },
    ],
  },
  apis: ['./src/routes/*.js'], // scanned relative to backend/ cwd
};

const spec = swaggerJsdoc(options);

function mount(app) {
  app.use(
    '/api-docs',
    swaggerUi.serve,
    swaggerUi.setup(spec, {
      customSiteTitle: 'Finance Tracker API Docs',
      explorer: true,
      customCss: '.swagger-ui .topbar { display: none }',
    })
  );
  app.get('/api-docs.json', (req, res) => res.json(spec));
}

module.exports = { mount, spec };
