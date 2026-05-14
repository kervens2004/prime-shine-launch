# Prime Shine Launch System

This is the real backend version for launch testing/deployment.

## Scheduling rule

- Customer start date = Wash 1
- 15 days later = Wash 2
- The same pattern repeats every month
- Basic = 1 car = 2 washes/month
- Standard = 2 cars = 4 washes/month
- Premium = 3 cars = 6 washes/month

## Includes

- Node.js / Express backend
- MongoDB database
- Admin login with hashed password
- Customer database
- Auto-generated recurring washes
- Today’s schedule
- Wash completion
- Tip tracking
- Signature capture
- Square payment links in admin settings
- Optional Twilio SMS reminders
- Render deployment files

## Local setup

1. Create `.env` from `.env.example`
2. Add your MongoDB connection string
3. Run:

```bash
npm install
npm start
```

Open:

```text
http://localhost:3000
```

## Render

Build command:

```bash
npm install
```

Start command:

```bash
npm start
```

Environment variables:

```text
MONGODB_URI=your MongoDB connection string
SESSION_SECRET=long random secret
ADMIN_PASSWORD=your first password
```

After first login, change the admin password inside Settings.

## Important

Square links are supported. Full Square subscription webhook automation is not included yet.
