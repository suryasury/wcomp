# SY WhatsApp Notifications — Shopify App

A public Shopify app that sends WhatsApp notifications to customers via the Meta WhatsApp Cloud API for order lifecycle events (confirmations, shipping updates, cancellations, refunds).

## Tech Stack

- **Backend**: Node.js 20+ / Express
- **Frontend**: React 18 / Shopify Polaris (embedded in Shopify Admin)
- **Database**: PostgreSQL with Prisma ORM
- **Queue**: BullMQ + Redis for reliable message delivery
- **WhatsApp**: Meta Cloud API (direct HTTP)
- **Auth**: Shopify OAuth with encrypted token storage

## Prerequisites

- Node.js >= 20.10.0
- PostgreSQL 15+
- Redis 7+
- A [Shopify Partner account](https://partners.shopify.com/) with a development store
- A [Meta Business account](https://business.facebook.com/) with WhatsApp Business API access

## Setup

1. **Clone and install**

   ```bash
   cd sy
   npm install
   ```

2. **Configure environment**

   ```bash
   cp .env.example .env
   ```

   Fill in all required values in `.env`:
   - `SHOPIFY_API_KEY` and `SHOPIFY_API_SECRET` from your Shopify Partner Dashboard
   - `DATABASE_URL` for your PostgreSQL instance
   - `REDIS_URL` for your Redis instance
   - `ENCRYPTION_KEY` — a random 32+ character string for encrypting stored tokens

3. **Set up the database**

   ```bash
   npx prisma generate
   npx prisma db push
   ```

4. **Run the app**

   ```bash
   # Start both server and frontend dev server
   npm run dev

   # In a separate terminal, start the message queue worker
   npm run worker
   ```

5. **Configure Shopify**

   Update `shopify.app.toml` with your app's `client_id` and `application_url`.

## Project Structure

```
sy/
├── prisma/              # Database schema and migrations
├── server/
│   ├── config/          # App configuration (env, Shopify, WhatsApp)
│   ├── middleware/       # Auth, webhook verification, rate limiting
│   ├── routes/          # Express route handlers
│   │   ├── api/         # REST API endpoints (templates, settings, analytics, customers)
│   │   ├── auth.js      # Shopify OAuth flow
│   │   ├── gdpr.js      # GDPR compliance endpoints
│   │   └── webhooks.js  # Shopify + WhatsApp webhook handlers
│   ├── services/        # Business logic (message orchestration, WhatsApp API, Shopify API)
│   ├── workers/         # BullMQ queue workers
│   └── utils/           # Logging, encryption helpers
├── web/
│   └── src/
│       ├── components/  # Reusable Polaris components
│       ├── hooks/       # React hooks (API client)
│       ├── pages/       # Dashboard, Templates, Settings, Customers, MessageLog
│       └── utils/       # Formatters
├── shopify.app.toml     # Shopify app configuration
└── package.json
```

## Notification Events

| Event              | Shopify Webhook        | Description                     |
| ------------------ | ---------------------- | ------------------------------- |
| Order Confirmed    | `orders/create`        | New order placed                |
| Order Shipped      | `fulfillments/create`  | Order fulfilled/shipped         |
| Fulfillment Update | `fulfillments/update`  | Tracking status changed         |
| Order Cancelled    | `orders/cancelled`     | Order was cancelled             |
| Refund Issued      | `refunds/create`       | Refund processed                |

## WhatsApp Setup

1. Create a Meta Business App at [developers.facebook.com](https://developers.facebook.com/)
2. Add WhatsApp product to your app
3. Complete business verification
4. Get your Phone Number ID, Business Account ID, and System User Access Token
5. Enter these credentials in the app's Settings page

## API Endpoints

| Method | Path                                | Description                      |
| ------ | ----------------------------------- | -------------------------------- |
| GET    | `/api/health`                       | Health check                     |
| GET    | `/api/templates`                    | List all templates               |
| POST   | `/api/templates`                    | Create a template                |
| PUT    | `/api/templates/:id`                | Update a template                |
| POST   | `/api/templates/:id/submit`         | Submit template for WA approval  |
| DELETE | `/api/templates/:id`                | Delete a template                |
| GET    | `/api/settings`                     | Get shop settings                |
| PUT    | `/api/settings/whatsapp`            | Update WhatsApp credentials      |
| PUT    | `/api/settings/notifications/:type` | Toggle notification event        |
| GET    | `/api/customers`                    | List customers                   |
| POST   | `/api/customers`                    | Add a customer                   |
| PUT    | `/api/customers/:id/opt-in`         | Opt-in a customer                |
| PUT    | `/api/customers/:id/opt-out`        | Opt-out a customer               |
| POST   | `/api/customers/import`             | Bulk import customers            |
| GET    | `/api/analytics/summary`            | Dashboard summary stats          |
| GET    | `/api/analytics/stats`              | Detailed message statistics      |
| GET    | `/api/analytics/messages`           | Paginated message log            |

## Scripts

| Script          | Description                                |
| --------------- | ------------------------------------------ |
| `npm run dev`   | Start server + frontend in dev mode        |
| `npm run build` | Build frontend for production              |
| `npm start`     | Start production server                    |
| `npm run worker`| Start the BullMQ message queue worker      |
| `npm run db:migrate` | Run Prisma migrations                 |
| `npm run db:push`    | Push schema to database               |
| `npm run db:studio`  | Open Prisma Studio                    |

## License

Private — not for redistribution.
