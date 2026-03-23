# Guild Management Backend

Express + PostgreSQL backend implementing a hybrid RBAC-ABAC-ReBAC authorization model.

## Prerequisites

- Node.js 18+
- PostgreSQL
- `DATABASE_URL` set in environment or `.env`

Example `.env`:

```bash
DATABASE_URL=postgresql://localhost:5432/<ur own>
PORT=5000
JWT_SECRET=change_this_in_production
NODE_ENV=development
PORT=5000
JWT_SECRET=<generate it by yourself>
DATABASE_URL=postgresql://postgres:admin@localhost:5432/<ur own>
NODE_ENV=development
FRONTEND_URL=http://localhost:3000

#Resend API
RESEND_API_KEY = your own RESEND API key
EMAIL_FROM=Guild Management <your own domain
```

## Install

```bash
npm install
```

## Initialize Database

```bash
npm run init-db
```

## Run Server

```bash
npm run dev
```

or

```bash
npm start
```

## Testing

Run the backend test suite:

```bash
npm test
```

Run with open-handle detection (recommended for submission evidence):

```bash
npx jest tests/ --verbose --detectOpenHandles
```

Expected scope:

- `tests/authorization.test.js` — model unit tests (`Permission`, `Policy`, `Relationship`)
- `tests/middleware.test.js` — hybrid `authorize` middleware pipeline tests
- `tests/routes.test.js` — HTTP route tests using `supertest`
