import process from "node:process";

try {
  // Node 20.12+ / 21.7+. Safe to ignore when .env does not exist.
  process.loadEnvFile?.();
} catch {
  // no .env file — defaults below are used
}

const isProduction = process.env.NODE_ENV === "production";

export const config = {
  isProduction,
  port: Number(process.env.PORT || 4000),
  jwtSecret:
    process.env.JWT_SECRET ||
    "sagara-dev-secret-change-me-before-deploying-8f3a9c2e",
  clientOrigin: process.env.CLIENT_ORIGIN || "http://localhost:5173",
  cookieName: "sagara_session",
  sessionDays: 7,
  demoEmail: "demo@sagara.id",
  demoPassword: "sagara123",
  demoPin: "123456",
  midtrans: {
    serverKey: (process.env.MIDTRANS_SERVER_KEY || "").trim(),
    clientKey: (process.env.MIDTRANS_CLIENT_KEY || "").trim(),
    merchantId: (process.env.MIDTRANS_MERCHANT_ID || "").trim(),
    isProduction: process.env.MIDTRANS_IS_PRODUCTION === "true",
    snapScriptUrl:
      process.env.MIDTRANS_IS_PRODUCTION === "true"
        ? "https://app.midtrans.com/snap/snap.js"
        : "https://app.sandbox.midtrans.com/snap/snap.js",
    snapApiUrl:
      process.env.MIDTRANS_IS_PRODUCTION === "true"
        ? "https://app.midtrans.com/snap/v1/transactions"
        : "https://app.sandbox.midtrans.com/snap/v1/transactions",
    coreApiUrl:
      process.env.MIDTRANS_IS_PRODUCTION === "true"
        ? "https://api.midtrans.com/v2"
        : "https://api.sandbox.midtrans.com/v2",
  },
};

if (
  isProduction &&
  config.jwtSecret ===
    "sagara-dev-secret-change-me-before-deploying-8f3a9c2e"
) {
  console.warn(
    "[sagara] PERINGATAN: JWT_SECRET default dipakai di production. Set JWT_SECRET di environment.",
  );
}
