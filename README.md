# 🛡️ WebGuard Backend

WebGuard is a secure session management and token verification service designed to integrate seamlessly with the **FireAPI Tools Marketplace via SSO (Single Sign-On)**.

This backend handles user synchronization, tool-specific token issuance, and real-time verification of FireAPI sessions.

---

## 🚀 Getting Started

### 1. Installation
```bash
# Clone the repository and navigate to the directory
npm install
```

### 2. Environment Setup
Create a `.env` file from the example:
```bash
cp .env.example .env
```

**Required Variables:**
- `DATABASE_URL`: Your MySQL/PostgreSQL connection string.
- `FIREAPI_BACKEND_URL`: The URL of the main FireAPI platform (e.g., `http://localhost:8000`).
- `FRONTEND_URL`: The URL of your WebGuard dashboard (e.g., `http://localhost:5007`).
- `PORT`: Server port (default: 4010).

### 3. Database Initialization
```bash
# Generate Prisma Client
npx prisma generate

# Apply Migrations
npx prisma migrate dev --name init
```

### 4. Run Development Server
```bash
npm run dev
```

---

## 🔑 FireAPI SSO Flow for Developers

WebGuard implements the following flow to authenticate users coming from FireAPI:

1.  **Redirection**: User clicks "Open Tool" on FireAPI. FireAPI redirects them to WebGuard with a `token`.
2.  **Verification**: WebGuard calls `FIREAPI_BACKEND_URL/api/sso/verify` with the token.
3.  **Sync**: WebGuard receives rich metadata (user info, tool ID, plan name) and mirrors the user in its local database.
4.  **Session**: WebGuard returns a local session to the frontend.

### Primary SSO Endpoint
`POST /api/users/sso-login`
- **Body**: `{ token: string, userData: Object }`
- **Result**: Authenticates the user and sets up the local WebGuard profile.

---

## 🛠️ API Documentation

### Users & Authentication
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/api/users/sso-login` | Main SSO login for FireAPI users |
| `POST` | `/api/users/verify` | Legacy/Internal token verification |
| `GET` | `/api/users` | List all registered users (Admin) |
| `DELETE` | `/api/users/:id`| Revoke user access |

### Tool Tokens
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/api/tokens` | Issue a new API token for client tools |
| `GET` | `/api/tokens/check-status/:id` | Real-time status check for broad-token |

---

## 📂 Project Structure

```text
src/
├── controllers/    # Business logic for Users and Tokens
├── routes/         # Express route definitions
├── utils/          # Helpers (Prisma client, Logger)
└── index.ts        # Server entry point & Middleware config
```

---

## 💡 Developer Tips (Newbies)

- **CORS Errors**: If you see CORS errors in the browser, ensure your `FRONTEND_URL` in `.env` matches your browser URL exactly.
- **SSO Testing**: Use the **FireAPI Admin Dashboard** to "Launch Test Iframe" to verify the token handshake.
- **Prisma Studio**: Run `npx prisma studio` to view and edit your database records visually during development.

---

Built with ❤️ for the FireAPI Developer Community.
