
# Identity Profile Management API Guild GamerZ Alliance

- To set it up for use, ensure you have the following:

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

- npm install

### Initialize Database
 - npm run init-db

## Running the Project
- Download postgresSQL and pgAdmin 4
- I used admin as the password for accessing the Database.It should be the same for you
- cd backend
- npm run dev
- On another terminal, cd frontend
- npm start
